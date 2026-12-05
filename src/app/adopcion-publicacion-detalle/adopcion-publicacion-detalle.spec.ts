import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Swal from 'sweetalert2';

import { AdopcionPublicacionDetalle } from './adopcion-publicacion-detalle';
import { AuthService } from '../services/auth';
import { RealtimeEventosService } from '../services/realtime-eventos.service';

describe('AdopcionPublicacionDetalle', () => {
  let fixture: ComponentFixture<AdopcionPublicacionDetalle>;
  let component: AdopcionPublicacionDetalle;
  let httpMock: HttpTestingController;
  let paramMap$: BehaviorSubject<any>;
  let esJuridico = true;

  const detalleMock = {
    id: 55,
    animal: { id: 25, nombre: 'Luna', raza: 'Mestizo', especie: 'Canino', sexo: 'Hembra', edad: '2 años' },
    imagenes: ['https://cdn.example/luna1.jpg', 'https://cdn.example/luna2.jpg'],
    descripcion: 'Sociable y cariñosa',
    estado: 'Publicada',
    publicado_por: { id: 3, nombre: 'Dra. Gómez' },
    fecha_publicacion: '2026-11-20T10:00:00Z',
    cerrada_por: null,
    fecha_cierre: null,
    motivo_cierre: null,
    total_solicitudes: 2,
    solicitudes_pendientes: 1,
    solicitudes: [
      {
        id: 1,
        nombre: 'Carlos Ruiz',
        cedula: '101010',
        telefono: '3001112222',
        correo: 'carlos@mail.com',
        mensaje: 'Me gustaría adoptarla',
        fecha_solicitud: '2026-11-21T08:00:00Z',
        estado: 'Rechazada',
        fecha_respuesta: '2026-11-21T09:00:00Z',
        respondida_por: 'Dr. Jurídico'
      },
      {
        id: 2,
        nombre: 'Ana Pérez',
        cedula: '202020',
        telefono: '3119998888',
        correo: 'ana@mail.com',
        mensaje: 'Tengo patio amplio',
        fecha_solicitud: '2026-11-22T08:00:00Z',
        estado: 'Pendiente',
        fecha_respuesta: null,
        respondida_por: null
      }
    ]
  };

  beforeEach(async () => {
    esJuridico = true;
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '55' }));

    await TestBed.configureTestingModule({
      imports: [AdopcionPublicacionDetalle],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
        {
          provide: AuthService,
          useValue: {
            isJuridico: () => esJuridico,
            isAdmin: () => !esJuridico
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AdopcionPublicacionDetalle);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('muestra fotos, datos del animal y ordena solicitudes pendientes primero', () => {
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
    fixture.detectChanges();

    const ordenadas = component.solicitudesOrdenadas;
    expect(ordenadas[0].nombre).toBe('Ana Pérez');
    expect(ordenadas[0].estado).toBe('Pendiente');
    expect(ordenadas[1].nombre).toBe('Carlos Ruiz');

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Solicitudes (2)');
    expect(el.textContent).toContain('202020');
    expect(el.querySelector('a[href="tel:3119998888"]')).toBeTruthy();
    expect(el.querySelector('a[href="mailto:ana@mail.com"]')).toBeTruthy();
    expect(el.querySelectorAll('img').length).toBe(2);
  });

  it('oculta todos los botones de acción cuando el rol es Administrador (solo lectura)', () => {
    esJuridico = false;
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent || '';
    expect(texto).not.toContain('Marcar como adoptado');
    expect(texto).not.toContain('Cancelar publicación');
    expect(texto).not.toContain('Rechazar todas');
    const botonesRechazar = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .filter(b => (b.textContent || '').trim() === 'Rechazar');
    expect(botonesRechazar.length).toBe(0);
  });

  it('muestra error claro y enlace de regreso en 403/404', () => {
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/'))
      .flush({ codigo: 'NO_AUTORIZADO', mensaje: 'Acceso denegado a esta publicación.' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Acceso denegado a esta publicación.');
    expect(el.querySelector('a[href="/inicio-admin/adopciones/publicaciones"]')).toBeTruthy();
  });

  it('permite a Jurídico rechazar una solicitud pendiente y recarga', async () => {
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
    fixture.detectChanges();

    const swalSpy = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true } as any);

    await component.rechazarSolicitud(component.solicitudesOrdenadas[0]);

    expect(swalSpy).toHaveBeenCalledWith(expect.objectContaining({
      title: '¿Rechazar la solicitud de Ana Pérez?',
      text: 'No podrá volver a pedir este animal durante 3 horas.'
    }));

    const postRechazar = httpMock.expectOne(r => r.method === 'POST' && r.url.includes('/api/adopciones/solicitudes/2/rechazar/'));
    postRechazar.flush({});

    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
  });

  it('rechazarTodas ejecuta doble confirmación con cuenta regresiva de 4 segundos y recarga', async () => {
    vi.useFakeTimers();
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
    fixture.detectChanges();

    const btnMock = document.createElement('button');
    vi.spyOn(Swal, 'getConfirmButton').mockReturnValue(btnMock);

    const swalSpy = vi.spyOn(Swal, 'fire')
      .mockResolvedValueOnce({ isConfirmed: true } as any)
      .mockImplementationOnce((opts: any) => {
        opts.didOpen?.();
        expect(btnMock.disabled).toBe(true);
        expect(btnMock.textContent).toBe('Rechazar todas (4)');

        vi.advanceTimersByTime(1000);
        expect(btnMock.textContent).toBe('Rechazar todas (3)');

        vi.advanceTimersByTime(3000);
        expect(btnMock.disabled).toBe(false);
        expect(btnMock.textContent).toBe('Rechazar todas');

        opts.willClose?.();
        return Promise.resolve({ isConfirmed: true } as any);
      })
      .mockResolvedValueOnce({ isConfirmed: true } as any);

    await component.rechazarTodas();

    expect(swalSpy).toHaveBeenCalled();
    const postTodas = httpMock.expectOne(r => r.method === 'POST' && r.url.includes('/api/adopciones/publicaciones/55/rechazar-todas/'));
    postTodas.flush({ rechazadas: 1 });

    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
  });

  it('permite marcar como adoptado y cancelar publicación para Jurídico', async () => {
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
    fixture.detectChanges();

    vi.spyOn(Swal, 'fire').mockResolvedValueOnce({ isConfirmed: true, value: 'Adoptada por familia' } as any)
      .mockResolvedValueOnce({ isConfirmed: true } as any);

    await component.marcarComoAdoptado();
    const reqAdoptado = httpMock.expectOne(r => r.method === 'POST' && r.url.includes('/api/adopciones/25/marcar-adoptado/'));
    expect(reqAdoptado.request.body).toEqual({ motivo: 'Adoptada por familia' });
    reqAdoptado.flush({});
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);

    vi.spyOn(Swal, 'fire').mockResolvedValueOnce({ isConfirmed: true, value: 'Cancelada por control médico' } as any)
      .mockResolvedValueOnce({ isConfirmed: true } as any);

    await component.cancelarPublicacion();
    const reqCancelar = httpMock.expectOne(r => r.method === 'POST' && r.url.includes('/api/adopciones/25/retirar/'));
    expect(reqCancelar.request.body).toEqual({ motivo: 'Cancelada por control médico' });
    reqCancelar.flush({});
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
  });

  it('se refresca en vivo con adopcion.solicitud_recibida', async () => {
    httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/publicaciones/55/')).flush(detalleMock);
    const cargarSpy = vi.spyOn(component, 'cargarDetalle');
    const realtime = TestBed.inject(RealtimeEventosService);

    realtime.emitir({
      type: 'event',
      schema_version: '1',
      event_id: 'ev-det-1',
      event_type: 'adopcion.solicitud_recibida',
      categoria: 'NP',
      modulo: 'adopciones',
      timestamp: new Date().toISOString(),
      data: {}
    });

    await vi.waitFor(() => expect(cargarSpy).toHaveBeenCalled(), { timeout: 2000 });
    for (const req of httpMock.match(() => true)) {
      req.flush(detalleMock);
    }
  });
});
