import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdopcionesPublicaciones } from './adopciones-publicaciones';
import { RealtimeEventosService } from '../services/realtime-eventos.service';

describe('AdopcionesPublicaciones', () => {
  let fixture: ComponentFixture<AdopcionesPublicaciones>;
  let component: AdopcionesPublicaciones;
  let httpMock: HttpTestingController;

  const samplePublicaciones = [
    {
      id: 10,
      animal: { id: 25, nombre: 'Luna', raza: 'Mestizo', especie: 'Canino', sexo: 'Hembra', edad: '2 años' },
      imagenes: ['https://cdn.example/luna.jpg'],
      descripcion: 'Muy sociable',
      estado: 'Publicada',
      publicado_por: { id: 3, nombre: 'Dra. Gómez' },
      fecha_publicacion: '2026-11-20T10:00:00Z',
      cerrada_por: null,
      fecha_cierre: null,
      motivo_cierre: null,
      total_solicitudes: 5,
      solicitudes_pendientes: 2
    },
    {
      id: 11,
      animal: { id: 26, nombre: 'Rocky', raza: 'Criollo', especie: 'Canino', sexo: 'Macho', edad: '4 años' },
      imagenes: ['https://cdn.example/rocky.jpg'],
      descripcion: 'Adoptado',
      estado: 'Cancelada',
      publicado_por: { id: 3, nombre: 'Dra. Gómez' },
      fecha_publicacion: '2026-11-10T10:00:00Z',
      cerrada_por: { id: 2, nombre: 'Dr. Jurídico' },
      fecha_cierre: '2026-11-15T12:00:00Z',
      motivo_cierre: 'Reingreso médico',
      total_solicitudes: 1,
      solicitudes_pendientes: 0
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdopcionesPublicaciones],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(AdopcionesPublicaciones);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('carga las publicaciones iniciales y muestra sus datos, cierre y contadores', () => {
    const req = httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/'));
    expect(req.request.params.has('estado')).toBe(false);
    req.flush({ results: samplePublicaciones });
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent || '';
    expect(texto).toContain('Luna');
    expect(texto).toContain('Dra. Gómez');
    expect(texto).toContain('5 solicitudes · 2 pendientes');
    expect(texto).toContain('Rocky');
    expect(texto).toContain('Dr. Jurídico');
    expect(texto).toContain('Reingreso médico');

    const enlaces = Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(enlaces[0].getAttribute('href')).toBe('/inicio-admin/adopciones/publicaciones/10');
  });

  it('filtra por pestañas enviando el query param estado correcto y muestra estado vacío', () => {
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/')).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No hay publicaciones para mostrar');

    const btnAdoptadas = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((b) => (b.textContent || '').trim() === 'Adoptadas')!;
    btnAdoptadas.click();
    fixture.detectChanges();

    const reqFiltrado = httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/'));
    expect(reqFiltrado.request.params.get('estado')).toBe('Adoptada');
    reqFiltrado.flush([]);
    fixture.detectChanges();
  });

  it('se refresca en vivo con el evento adopcion.catalogo_actualizado', async () => {
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/')).flush([]);
    const cargarSpy = vi.spyOn(component, 'cargarPublicaciones');
    const realtime = TestBed.inject(RealtimeEventosService);

    realtime.emitir({
      type: 'event',
      schema_version: '1',
      event_id: 'ev-pub-1',
      event_type: 'adopcion.catalogo_actualizado',
      categoria: 'AS',
      modulo: 'adopciones',
      timestamp: new Date().toISOString(),
      data: {}
    });

    await vi.waitFor(() => expect(cargarSpy).toHaveBeenCalled(), { timeout: 2000 });
    for (const req of httpMock.match(() => true)) {
      req.flush([]);
    }
  });
});
