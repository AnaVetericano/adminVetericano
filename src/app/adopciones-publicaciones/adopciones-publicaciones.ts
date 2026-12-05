import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { debounceTime } from 'rxjs/operators';
import { environment, BACKEND_CLOUD_URL } from '../../environments/environment';
import { RealtimeEventosService } from '../services/realtime-eventos.service';
import { AnimalIconComponent } from '../animal-icon/animal-icon';
import { PageTitleComponent } from '../page-title/page-title';
import { PaginadorComponent, PaginarPipe, TAMANO_PAGINA_PREDETERMINADO } from '../paginador/paginador';

export type FiltroEstadoPublicacion = 'Todas' | 'Publicada' | 'Adoptada' | 'Cancelada';

export interface PublicacionAdopcionItem {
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
}

@Component({
  selector: 'app-adopciones-publicaciones',
  standalone: true,
  imports: [CommonModule, RouterLink, AnimalIconComponent, PageTitleComponent, PaginadorComponent, PaginarPipe],
  templateUrl: './adopciones-publicaciones.html'
})
export class AdopcionesPublicaciones implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly baseUrl = (environment.backendUrl || BACKEND_CLOUD_URL).replace(/\/+$/, '');
  private readonly apiUrl = `${this.baseUrl}/api/adopciones/publicaciones/`;
  private readonly defaultImagen = 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=600&q=80';

  readonly pestanas: { valor: FiltroEstadoPublicacion; etiqueta: string }[] = [
    { valor: 'Todas', etiqueta: 'Todas' },
    { valor: 'Publicada', etiqueta: 'Publicadas' },
    { valor: 'Adoptada', etiqueta: 'Adoptadas' },
    { valor: 'Cancelada', etiqueta: 'Canceladas' }
  ];

  filtroEstado: FiltroEstadoPublicacion = 'Todas';
  publicaciones: PublicacionAdopcionItem[] = [];
  cargando = true;
  errorCarga = '';
  pagina = 1;
  tamanoPagina = TAMANO_PAGINA_PREDETERMINADO;

  constructor() {
    inject(RealtimeEventosService)
      .on(['adopcion.catalogo_actualizado', 'adopcion.solicitud_recibida'])
      .pipe(debounceTime(1000), takeUntilDestroyed())
      .subscribe(() => this.cargarPublicaciones());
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

  ngOnInit(): void {
    this.cargarPublicaciones();
  }

  seleccionarEstado(estado: FiltroEstadoPublicacion): void {
    if (this.filtroEstado === estado) return;
    this.filtroEstado = estado;
    this.pagina = 1;
    this.cargarPublicaciones();
  }

  cargarPublicaciones(): void {
    this.cargando = true;
    this.errorCarga = '';
    this.cdr.detectChanges();

    let params = new HttpParams();
    if (this.filtroEstado !== 'Todas') {
      params = params.set('estado', this.filtroEstado);
    }

    this.http.get<any>(this.apiUrl, { headers: this.authHeaders, params }).subscribe({
      next: (resp) => {
        const lista = Array.isArray(resp) ? resp : (Array.isArray(resp?.results) ? resp.results : []);
        this.publicaciones = lista.map((item: any) => this.normalizarPublicacion(item));
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cargando = false;
        this.errorCarga = err?.error?.mensaje || err?.error?.detail || 'No fue posible cargar el historial de publicaciones.';
        this.cdr.detectChanges();
      }
    });
  }

  private normalizarPublicacion(item: any): PublicacionAdopcionItem {
    const imagenesRaw: string[] = Array.isArray(item?.imagenes)
      ? item.imagenes.filter((img: any) => typeof img === 'string' && img.trim())
      : [];
    const animal = item?.animal || {};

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
      total_solicitudes: Number(item?.total_solicitudes ?? 0),
      solicitudes_pendientes: Number(item?.solicitudes_pendientes ?? 0)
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

  claseEstadoBadge(estado: string): string {
    if (estado === 'Adoptada') {
      return 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]';
    }
    if (estado === 'Cancelada') {
      return 'bg-slate-100 border-slate-300 text-slate-600';
    }
    return 'bg-[#4141A5]/5 border-[#4141A5]/20 text-[#4141A5]';
  }

  formatearFecha(fechaStr?: string | null): string {
    if (!fechaStr) return 'Sin fecha';
    const d = new Date(fechaStr);
    if (isNaN(d.getTime())) return fechaStr;
    return d.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }
}
