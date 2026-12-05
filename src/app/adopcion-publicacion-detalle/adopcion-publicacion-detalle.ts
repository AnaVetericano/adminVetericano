import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { debounceTime } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { environment, BACKEND_CLOUD_URL } from '../../environments/environment';
import { AuthService } from '../services/auth';
import { RealtimeEventosService } from '../services/realtime-eventos.service';
import { AnimalIconComponent } from '../animal-icon/animal-icon';
import { PageTitleComponent } from '../page-title/page-title';

export interface SolicitudAdopcionItem {
  id: number;
  nombre: string;
  cedula: string;
  telefono: string;
  correo: string;
  mensaje: string;
  fecha_solicitud: string;
  estado: 'Pendiente' | 'Rechazada' | 'Cerrada' | string;
  fecha_respuesta: string | null;
  respondida_por: string | { id?: number; nombre?: string } | null;
}

export interface PublicacionDetalle {
  id: number;
  animal: {
    id: number;
    nombre: string;
    raza: string;
    especie: string;
    sexo: string;
    edad: string;
  };
  imagenes: string[];
  descripcion: string;
  estado: 'Publicada' | 'Cancelada' | 'Adoptada' | string;
  publicado_por: { id?: number; nombre: string } | null;
  fecha_publicacion: string;
  cerrada_por: { id?: number; nombre: string } | null;
  fecha_cierre: string | null;
  motivo_cierre: string | null;
  total_solicitudes: number;
  solicitudes_pendientes: number;
  solicitudes: SolicitudAdopcionItem[];
}

@Component({
  selector: 'app-adopcion-publicacion-detalle',
  standalone: true,
  imports: [CommonModule, RouterLink, AnimalIconComponent, PageTitleComponent],
  templateUrl: './adopcion-publicacion-detalle.html'
})
export class AdopcionPublicacionDetalle implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly authService = inject(AuthService);

  private readonly baseUrl = (environment.backendUrl || BACKEND_CLOUD_URL).replace(/\/+$/, '');
  private readonly defaultImagen = 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=600&q=80';

  publicacionId: string | null = null;
  publicacion: PublicacionDetalle | null = null;
  cargando = true;
  errorCarga = '';
  fotoAmpliada: string | null = null;
  procesandoAccion = false;

  private intervaloCountdown: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(RealtimeEventosService)
      .on(['adopcion.catalogo_actualizado', 'adopcion.solicitud_recibida'])
      .pipe(debounceTime(1000), takeUntilDestroyed())
      .subscribe(() => this.cargarDetalle());
  }

  private get authHeaders(): HttpHeaders {
    const token = localStorage.getItem('token');
    return token
      ? new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        })
      : new HttpHeaders({ 'Content-Type': 'application/json' });
  }

  get esJuridico(): boolean {
    return this.authService.isJuridico();
  }

  get solicitudesOrdenadas(): SolicitudAdopcionItem[] {
    if (!this.publicacion?.solicitudes) return [];
    const pendientes = this.publicacion.solicitudes.filter((s) => s.estado === 'Pendiente');
    const otras = this.publicacion.solicitudes.filter((s) => s.estado !== 'Pendiente');
    return [...pendientes, ...otras];
  }

  get totalPendientes(): number {
    if (!this.publicacion?.solicitudes) return 0;
    return this.publicacion.solicitudes.filter((s) => s.estado === 'Pendiente').length;
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      this.publicacionId = params.get('id');
      this.cargarDetalle();
    });
  }

  ngOnDestroy(): void {
    this.limpiarCountdown();
  }

  private limpiarCountdown(): void {
    if (this.intervaloCountdown) {
      clearInterval(this.intervaloCountdown);
      this.intervaloCountdown = null;
    }
  }

  cargarDetalle(): void {
    const id = (this.publicacionId || '').trim();
    if (!id) {
      this.cargando = false;
      this.errorCarga = 'No se especificó el identificador de la publicación.';
      this.cdr.detectChanges();
      return;
    }

    this.cargando = true;
    this.errorCarga = '';
    this.cdr.detectChanges();

    this.http.get<any>(`${this.baseUrl}/api/adopciones/publicaciones/${id}/`, { headers: this.authHeaders }).subscribe({
      next: (resp) => {
        this.publicacion = this.normalizarDetalle(resp);
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.publicacion = null;
        this.cargando = false;
        const msgBackend = err?.error?.mensaje || err?.error?.detail;
        if (msgBackend) {
          this.errorCarga = msgBackend;
        } else if (err?.status === 403) {
          this.errorCarga = 'No tienes permiso para ver esta publicación.';
        } else if (err?.status === 404) {
          this.errorCarga = 'No se encontró la publicación de adopción solicitada.';
        } else {
          this.errorCarga = 'No fue posible cargar el detalle de la publicación.';
        }
        this.cdr.detectChanges();
      }
    });
  }

  private normalizarDetalle(item: any): PublicacionDetalle {
    const imagenesRaw: string[] = Array.isArray(item?.imagenes)
      ? item.imagenes.filter((img: any) => typeof img === 'string' && img.trim())
      : [];
    const animal = item?.animal || {};
    const solicitudesRaw: any[] = Array.isArray(item?.solicitudes) ? item.solicitudes : [];

    return {
      id: Number(item?.id || 0),
      animal: {
        id: Number(animal?.id || 0),
        nombre: animal?.nombre || 'Animal de compañía',
        raza: animal?.raza || 'Mestizo',
        especie: animal?.especie || 'Canino',
        sexo: animal?.sexo || 'Sin dato',
        edad: animal?.edad || 'Sin dato'
      },
      imagenes: imagenesRaw.length > 0 ? imagenesRaw.map((img) => this.normalizarImagen(img)) : [this.defaultImagen],
      descripcion: item?.descripcion || '',
      estado: item?.estado || 'Publicada',
      publicado_por: item?.publicado_por ? { id: item.publicado_por.id, nombre: item.publicado_por.nombre || 'Usuario' } : null,
      fecha_publicacion: item?.fecha_publicacion || '',
      cerrada_por: item?.cerrada_por ? { id: item.cerrada_por.id, nombre: item.cerrada_por.nombre || 'Usuario' } : null,
      fecha_cierre: item?.fecha_cierre || null,
      motivo_cierre: item?.motivo_cierre || null,
      total_solicitudes: Number(item?.total_solicitudes ?? solicitudesRaw.length),
      solicitudes_pendientes: Number(item?.solicitudes_pendientes ?? solicitudesRaw.filter((s) => s?.estado === 'Pendiente').length),
      solicitudes: solicitudesRaw.map((s) => ({
        id: Number(s?.id || 0),
        nombre: s?.nombre || '',
        cedula: s?.cedula || '',
        telefono: s?.telefono || '',
        correo: s?.correo || '',
        mensaje: s?.mensaje || '',
        fecha_solicitud: s?.fecha_solicitud || '',
        estado: s?.estado || 'Pendiente',
        fecha_respuesta: s?.fecha_respuesta || null,
        respondida_por: s?.respondida_por ?? null
      }))
    };
  }

  private normalizarImagen(url?: string | null): string {
    if (!url || !url.trim() || url === 'null' || url === 'undefined') {
      return this.defaultImagen;
    }
    const u = url.trim();
    if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('data:image/') || u.startsWith('blob:')) {
      return u;
    }
    if (u.startsWith('/')) {
      return `${this.baseUrl}${u}`;
    }
    return `${this.baseUrl}/media/${u}`;
  }

  abrirFoto(url: string): void {
    this.fotoAmpliada = url;
  }

  cerrarFoto(): void {
    this.fotoAmpliada = null;
  }

  nombreRespondidaPor(val: string | { id?: number; nombre?: string } | null): string {
    if (!val) return '';
    if (typeof val === 'string') return val;
    return val.nombre || '';
  }

  claseEstadoPublicacion(estado: string): string {
    if (estado === 'Adoptada') return 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]';
    if (estado === 'Cancelada') return 'bg-slate-100 border-slate-300 text-slate-600';
    return 'bg-[#4141A5]/5 border-[#4141A5]/20 text-[#4141A5]';
  }

  claseEstadoSolicitud(estado: string): string {
    if (estado === 'Pendiente') return 'bg-[#FFF4E5] border-[#FCD9A6] text-[#9A5B13]';
    if (estado === 'Rechazada') return 'bg-[#FEECEB] border-[#F5B7B1] text-[#B42318]';
    return 'bg-slate-100 border-slate-300 text-slate-600';
  }

  formatearFecha(fechaStr?: string | null): string {
    if (!fechaStr) return 'Sin fecha';
    const d = new Date(fechaStr);
    if (isNaN(d.getTime())) return fechaStr;
    return d.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  async rechazarSolicitud(solicitud: SolicitudAdopcionItem): Promise<void> {
    if (!this.esJuridico || this.procesandoAccion || solicitud.estado !== 'Pendiente') return;

    const confirmacion = await Swal.fire({
      title: `¿Rechazar la solicitud de ${solicitud.nombre}?`,
      text: 'No podrá volver a pedir este animal durante 3 horas.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Rechazar',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'qa-destructivo' }
    });

    if (!confirmacion.isConfirmed) return;

    this.procesandoAccion = true;
    this.http.post<any>(
      `${this.baseUrl}/api/adopciones/solicitudes/${solicitud.id}/rechazar/`,
      {},
      { headers: this.authHeaders }
    ).subscribe({
      next: () => {
        this.procesandoAccion = false;
        this.mostrarToast('Solicitud rechazada');
        this.cargarDetalle();
      },
      error: (err) => {
        this.procesandoAccion = false;
        this.mostrarErrorBackend(err, 'No fue posible rechazar la solicitud.');
      }
    });
  }

  async rechazarTodas(): Promise<void> {
    if (!this.esJuridico || this.procesandoAccion || !this.publicacion) return;
    const pendientes = this.totalPendientes;
    if (pendientes <= 0) return;

    const primerPaso = await Swal.fire({
      title: '¿Rechazar todas las solicitudes pendientes?',
      text: `Esto rechazará las ${pendientes} solicitudes pendientes. No se puede deshacer.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'qa-destructivo' }
    });

    if (!primerPaso.isConfirmed) return;

    const segundoPaso = await Swal.fire({
      title: 'Confirmación final',
      text: `Se rechazarán las ${pendientes} solicitudes pendientes.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Rechazar todas (4)',
      cancelButtonText: 'Cancelar',
      customClass: { popup: 'qa-destructivo' },
      didOpen: () => {
        const btn = Swal.getConfirmButton();
        if (!btn) return;
        btn.disabled = true;
        let segundos = 4;
        btn.textContent = `Rechazar todas (${segundos})`;
        this.limpiarCountdown();
        this.intervaloCountdown = setInterval(() => {
          segundos -= 1;
          if (segundos > 0) {
            btn.textContent = `Rechazar todas (${segundos})`;
          } else {
            this.limpiarCountdown();
            btn.disabled = false;
            btn.textContent = 'Rechazar todas';
          }
        }, 1000);
      },
      willClose: () => {
        this.limpiarCountdown();
      }
    });

    this.limpiarCountdown();
    if (!segundoPaso.isConfirmed) return;

    this.procesandoAccion = true;
    this.http.post<{ rechazadas?: number }>(
      `${this.baseUrl}/api/adopciones/publicaciones/${this.publicacion.id}/rechazar-todas/`,
      {},
      { headers: this.authHeaders }
    ).subscribe({
      next: (resp) => {
        this.procesandoAccion = false;
        const cantidad = resp?.rechazadas ?? pendientes;
        this.mostrarToast(`Se rechazaron ${cantidad} solicitudes.`);
        this.cargarDetalle();
      },
      error: (err) => {
        this.procesandoAccion = false;
        this.mostrarErrorBackend(err, 'No fue posible rechazar las solicitudes pendientes.');
      }
    });
  }

  async marcarComoAdoptado(): Promise<void> {
    if (!this.esJuridico || this.procesandoAccion || !this.publicacion || this.publicacion.estado !== 'Publicada') return;

    const resultado = await Swal.fire({
      title: `¿Marcar a ${this.publicacion.animal.nombre} como adoptado?`,
      text: 'La publicación pasará a estado Adoptada.',
      input: 'textarea',
      inputLabel: 'Nota',
      inputPlaceholder: 'Nota opcional sobre la adopción...',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Marcar como adoptado',
      cancelButtonText: 'Cancelar'
    });

    if (!resultado.isConfirmed) return;

    const nota = String(resultado.value || '').trim();
    const body = nota ? { motivo: nota } : {};

    this.procesandoAccion = true;
    this.http.post<any>(
      `${this.baseUrl}/api/adopciones/${this.publicacion.animal.id}/marcar-adoptado/`,
      body,
      { headers: this.authHeaders }
    ).subscribe({
      next: () => {
        this.procesandoAccion = false;
        this.mostrarToast('Animal marcado como adoptado');
        this.cargarDetalle();
      },
      error: (err) => {
        this.procesandoAccion = false;
        this.mostrarErrorBackend(err, 'No fue posible marcar como adoptado.');
      }
    });
  }

  async cancelarPublicacion(): Promise<void> {
    if (!this.esJuridico || this.procesandoAccion || !this.publicacion || this.publicacion.estado !== 'Publicada') return;

    const resultado = await Swal.fire({
      title: `¿Cancelar la publicación de ${this.publicacion.animal.nombre}?`,
      text: 'Indica el motivo de la cancelación.',
      input: 'textarea',
      inputLabel: 'Motivo',
      inputPlaceholder: 'Escribe el motivo (mínimo 5 caracteres)...',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Cancelar publicación',
      cancelButtonText: 'Volver',
      customClass: { popup: 'qa-destructivo' },
      inputValidator: (valor) => {
        if (!valor || valor.trim().length < 5) {
          return 'El motivo debe tener al menos 5 caracteres.';
        }
        return null;
      }
    });

    if (!resultado.isConfirmed) return;

    const motivo = String(resultado.value || '').trim();
    this.procesandoAccion = true;
    this.http.post<any>(
      `${this.baseUrl}/api/adopciones/${this.publicacion.animal.id}/retirar/`,
      { motivo },
      { headers: this.authHeaders }
    ).subscribe({
      next: () => {
        this.procesandoAccion = false;
        this.mostrarToast('Publicación cancelada');
        this.cargarDetalle();
      },
      error: (err) => {
        this.procesandoAccion = false;
        this.mostrarErrorBackend(err, 'No fue posible cancelar la publicación.');
      }
    });
  }

  private mostrarToast(titulo: string): void {
    void Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: titulo,
      showConfirmButton: false,
      timer: 3000,
      timerProgressBar: true
    });
  }

  private mostrarErrorBackend(err: any, fallback: string): void {
    const mensaje = err?.error?.mensaje || err?.error?.detail || fallback;
    void Swal.fire({
      icon: 'error',
      title: 'No se pudo completar la acción',
      text: mensaje,
      confirmButtonText: 'Aceptar'
    });
  }
}
