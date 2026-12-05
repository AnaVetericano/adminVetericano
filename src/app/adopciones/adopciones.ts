import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { debounceTime } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { AuthService } from '../services/auth';
import { RealtimeEventosService } from '../services/realtime-eventos.service';
import { environment, BACKEND_CLOUD_URL } from '../../environments/environment';
import { AnimalIconComponent } from '../animal-icon/animal-icon';
import { PageTitleComponent } from '../page-title/page-title';
import { PaginadorComponent, PaginarPipe, TAMANO_PAGINA_PREDETERMINADO } from '../paginador/paginador';

export interface AnimalAdopcion {
  id?: number;
  nombre: string;
  raza: string;
  especie: string;
  sexo: string;
  edad: string;
  descripcion: string;
  imagen: string;
  imagenes: string[];
  estado: string;
  fecha: string;
  publicacion_id?: number | null;
  puede_retirar?: boolean;
  solicitudes_pendientes?: number;
}

@Component({
  selector: 'app-adopciones',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AnimalIconComponent, PageTitleComponent, PaginadorComponent, PaginarPipe],
  templateUrl: './adopciones.html',
  styleUrl: './adopciones.css',
})
export class Adopciones implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly authService = inject(AuthService);

  private readonly baseUrl = (environment.backendUrl || BACKEND_CLOUD_URL).replace(/\/+$/, '');
  private readonly apiUrl = `${this.baseUrl}/api/adopciones/`;
  private readonly defaultImagen = 'https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=600&q=80';

  pets: AnimalAdopcion[] = [];
  cargando = false;
  pagina = 1;
  tamanoPagina = TAMANO_PAGINA_PREDETERMINADO;
  searchTerm = '';

  constructor() {
    inject(RealtimeEventosService)
      .on(['adopcion.catalogo_actualizado', 'adopcion.solicitud_recibida', 'clinica.atencion_registrada'])
      .pipe(debounceTime(1000), takeUntilDestroyed())
      .subscribe(() => this.loadPets());
  }

  get puedeVerSolicitudes(): boolean {
    return this.authService.isAdmin() || this.authService.isJuridico();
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

  ngOnInit(): void {
    this.loadPets();
  }

  loadPets(): void {
    this.cargando = true;
    this.http.get<any>(this.apiUrl, { headers: this.authHeaders }).subscribe({
      next: (resp) => {
        const rawList: any[] = Array.isArray(resp) ? resp : (Array.isArray(resp?.results) ? resp.results : []);
        this.pets = rawList.map((p: any) => {
          const imagenesRaw: string[] = Array.isArray(p?.imagenes)
            ? p.imagenes.filter((img: any) => typeof img === 'string' && img.trim())
            : [];
          const primeraFoto = imagenesRaw[0] || p?.imagen || '';
          return {
            id: p?.id,
            nombre: p?.nombre || 'Animal de compañía CBA',
            raza: p?.raza || 'Mestizo',
            especie: p?.especie || 'Canino',
            sexo: p?.sexo || 'Sin dato',
            edad: p?.edad || 'Sin dato',
            descripcion: p?.descripcion || '',
            imagen: this.normalizarImagen(primeraFoto),
            imagenes: imagenesRaw.map((img) => this.normalizarImagen(img)),
            estado: p?.estado || 'Disponible',
            fecha: p?.fecha || '',
            publicacion_id: p?.publicacion_id ?? null,
            puede_retirar: Boolean(p?.puede_retirar),
            solicitudes_pendientes: typeof p?.solicitudes_pendientes === 'number' ? p.solicitudes_pendientes : 0
          };
        });
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cargando = false;
        this.cdr.detectChanges();
        console.error('Error al cargar las mascotas:', err);
        Swal.fire({
          icon: 'error',
          title: 'Error de conexión',
          text: err?.error?.mensaje || 'No fue posible cargar los animales de compañía. Verifique la conexión e intente nuevamente.'
        });
      }
    });
  }

  get filteredPets(): AnimalAdopcion[] {
    const q = this.searchTerm.trim().toLowerCase();
    if (!q) return this.pets;
    return this.pets.filter((pet) =>
      (pet.nombre && pet.nombre.toLowerCase().includes(q)) ||
      (pet.raza && pet.raza.toLowerCase().includes(q)) ||
      (pet.especie && pet.especie.toLowerCase().includes(q)) ||
      (pet.descripcion && pet.descripcion.toLowerCase().includes(q)) ||
      (pet.estado && pet.estado.toLowerCase().includes(q))
    );
  }
}
