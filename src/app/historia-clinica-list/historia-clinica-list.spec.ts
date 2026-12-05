import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, vi } from 'vitest';
import Swal from 'sweetalert2';

import { HistoriaClinicaItem, HistoriaClinicaListComponent } from './historia-clinica-list';
import { HistoriaClinicaService } from '../services/historia-clinica.service';
import { AuthService } from '../services/auth';
import { RealtimeEventosService } from '../services/realtime-eventos.service';

describe('HistoriaClinicaListComponent · regresiones de listado, publicación y retiro de adopción', () => {
  let fixture: ComponentFixture<HistoriaClinicaListComponent>;
  let component: HistoriaClinicaListComponent;
  let httpMock: HttpTestingController;
  let historiaSvc: HistoriaClinicaService;
  let authSvc: AuthService;
  let swalSpy: ReturnType<typeof vi.spyOn>;

  const crearFoto = (nombre = 'foto1.jpg'): File => new File(['img'], nombre, { type: 'image/jpeg' });

  const crearHistoriaHospitalizada = (overrides: Partial<HistoriaClinicaItem> = {}): HistoriaClinicaItem => ({
    id_historia: 10,
    id_animal: 25,
    id_consulta: 40,
    numero_historia: 'HC-10',
    fecha_apertura: '2026-11-18T10:00:00Z',
    estado_general: 'En observación',
    ingresa_cba: true,
    disponible_adopcion: false,
    animal_nombre: 'Luna',
    animal_especie: 'Canino',
    animal_raza: 'Mestizo',
    animal_sexo: 'Hembra',
    animal_foto: '',
    ...overrides
  });

  // Cambios directos a campos del componente: hay que marcar la vista antes de revisar (sin zone.js).
  const refrescar = () => {
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  };

  const tieneAlertaExito = (): boolean =>
    swalSpy.mock.calls.some((call: any[]) => call[0]?.icon === 'success');

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [HistoriaClinicaListComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    swalSpy = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, value: 'Motivo de prueba' } as any);
    httpMock = TestBed.inject(HttpTestingController);
    historiaSvc = TestBed.inject(HistoriaClinicaService);
    authSvc = TestBed.inject(AuthService);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(HistoriaClinicaListComponent);
    component = fixture.componentInstance;
    vi.spyOn(component, 'cargarHistorias').mockImplementation(() => {
      component.cargando = false;
    });
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('muestra el encabezado estándar <app-page-title> y no duplica los botones de acción', () => {
    component.cargando = false;
    component.mostrarHospitalizados = true;
    component.historias = [crearHistoriaHospitalizada()];
    component.aplicarFiltros();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('app-page-title')).toBeTruthy();

    const botones = Array.from(host.querySelectorAll('button')).map(b => (b.textContent || '').trim());
    expect(botones.filter(t => t === 'Hospitalizados').length).toBe(1);
    expect(botones.filter(t => t === 'Historias Normales').length).toBe(1);
    expect(botones.filter(t => t === 'Acta de Campo').length).toBe(1);
  });

  it('muestra "Enviar a adopción" solo para Veterinario y lo oculta para Administrador', () => {
    component.cargando = false;
    component.mostrarHospitalizados = true;
    component.historias = [crearHistoriaHospitalizada()];
    component.aplicarFiltros();

    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(false);
    refrescar();
    expect(fixture.nativeElement.textContent).not.toContain('Enviar a adopción');

    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    refrescar();
    expect(fixture.nativeElement.textContent).toContain('Enviar a adopción');
  });

  it('enviarAAdopcion() abre el modal con edad calculada y confirmarPublicacionAdopcion() publica vía FormData sin botón Ir a Adopciones', async () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    (component as any).mapaAnimales.set(25, { id_animal: 25, fecha_nacimiento: '2024-01-01', sexo: 'Hembra' });
    const historia = crearHistoriaHospitalizada();
    component.historias = [historia];

    component.enviarAAdopcion(historia);
    expect(component.historiaParaPublicar).toBe(historia);
    expect(component.datosModalPublicar).toBeTruthy();
    expect(component.datosModalPublicar?.edad).toContain('año');

    const foto1 = crearFoto('a.jpg');
    const foto2 = crearFoto('b.jpg');
    component.confirmarPublicacionAdopcion({ descripcion: 'Lista para adopción', fotos: [foto1, foto2] });

    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/historias/10/')).flush({});
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('consultas/?id_historia=10')).flush([{ id_consulta: 40, id_historia: 10 }]);
    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/consultas/40/')).flush({});
    httpMock.expectNone(req => req.url.includes('/animales/animales/'));

    const reqPublicar = httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/api/adopciones/25/publicar/'));
    expect(reqPublicar.request.body instanceof FormData).toBe(true);
    const fd = reqPublicar.request.body as FormData;
    expect(fd.get('descripcion')).toBe('Lista para adopción');
    expect(fd.getAll('fotos').length).toBe(2);
    reqPublicar.flush({ id: 25, publicacion_id: 99, imagen: 'https://cdn.example/luna.jpg' });

    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('/animales/estados/')).flush([]);
    const reqEstado = httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/animales/estados/'));
    expect(reqEstado.request.body).toEqual({
      id_animal: 25,
      nombre_estado: 'Disponible para Adopción',
      observacion: 'Alta médica de hospitalización CBA — Lista para adopción'
    });
    reqEstado.flush({ id_estado_animal: 1 });

    await vi.waitFor(() => expect(historia.disponible_adopcion).toBe(true));

    expect(historia.ingresa_cba).toBe(false);
    expect(historia.estado_general).toBe('Estable');
    expect(historiaSvc.obtenerEstadoAdopcionLocal(25)?.imagen).toBe('https://cdn.example/luna.jpg');
    expect(swalSpy).toHaveBeenCalledWith(expect.objectContaining({
      icon: 'success',
      confirmButtonText: 'Ver en Historias Normales'
    }));
    const llamadaExito = swalSpy.mock.calls.find((c: any[]) => c[0]?.icon === 'success')?.[0] as any;
    expect(llamadaExito.confirmButtonText).not.toBe('Ir a Adopciones');
    expect(llamadaExito.showCancelButton).toBeUndefined();
  });

  it('fallo en PATCH de historias clínicas: detiene el flujo sin continuar y no muestra éxito', async () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    const historia = crearHistoriaHospitalizada();
    component.historias = [historia];

    component.enviarAAdopcion(historia);
    component.confirmarPublicacionAdopcion({ descripcion: 'Desc', fotos: [crearFoto()] });

    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/historias/10/'))
      .flush({ mensaje: 'Error en historia' }, { status: 500, statusText: 'Server Error' });

    httpMock.expectNone(req => req.url.includes('/consultas/'));
    httpMock.expectNone(req => req.url.includes('/api/adopciones/'));
    httpMock.expectNone(req => req.url.includes('/animales/estados/'));

    await vi.waitFor(() => expect(swalSpy).toHaveBeenCalledTimes(1));
    expect(historia.ingresa_cba).toBe(true);
    expect(historia.disponible_adopcion).toBe(false);
    expect(tieneAlertaExito()).toBe(false);
    const alerta = swalSpy.mock.calls[0][0] as any;
    expect(alerta.icon).toBe('error');
    expect(alerta.text).toContain('actualización de la historia clínica');
    expect(alerta.text).toContain('Error en historia');
  });

  it('fallo en PATCH de consultas: detiene el flujo antes de publicar/estados y no muestra éxito', async () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    const historia = crearHistoriaHospitalizada();
    component.historias = [historia];

    component.enviarAAdopcion(historia);
    component.confirmarPublicacionAdopcion({ descripcion: 'Desc', fotos: [crearFoto()] });

    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/historias/10/')).flush({});
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('consultas/?id_historia=10')).flush([{ id_consulta: 40, id_historia: 10 }]);
    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/consultas/40/'))
      .flush({ mensaje: 'Fallo al cerrar hospitalización' }, { status: 500, statusText: 'Server Error' });

    httpMock.expectNone(req => req.url.includes('/api/adopciones/'));
    httpMock.expectNone(req => req.url.includes('/animales/estados/'));

    await vi.waitFor(() => expect(swalSpy).toHaveBeenCalledTimes(1));
    expect(historia.ingresa_cba).toBe(true);
    expect(historia.disponible_adopcion).toBe(false);
    expect(tieneAlertaExito()).toBe(false);
    const alerta = swalSpy.mock.calls[0][0] as any;
    expect(alerta.icon).toBe('error');
    expect(alerta.text).toContain('actualización de las consultas hospitalarias');
  });

  it('fallo en POST publicar de adopciones: no continúa a estados y muestra el mensaje del backend', async () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    const historia = crearHistoriaHospitalizada();
    component.historias = [historia];

    component.enviarAAdopcion(historia);
    component.confirmarPublicacionAdopcion({ descripcion: 'Desc', fotos: [crearFoto()] });

    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/historias/10/')).flush({});
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('consultas/?id_historia=10')).flush([]);
    httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/api/adopciones/25/publicar/'))
      .flush({ codigo: 'ERROR_PUBLICAR', mensaje: 'Solo el veterinario puede publicar.' }, { status: 403, statusText: 'Forbidden' });

    httpMock.expectNone(req => req.url.includes('/animales/estados/'));

    await vi.waitFor(() => expect(swalSpy).toHaveBeenCalledTimes(1));
    expect(historia.ingresa_cba).toBe(true);
    expect(historia.disponible_adopcion).toBe(false);
    expect(tieneAlertaExito()).toBe(false);
    const alerta = swalSpy.mock.calls[0][0] as any;
    expect(alerta.icon).toBe('error');
    expect(alerta.text).toContain('Solo el veterinario puede publicar.');
  });

  it('fallo en POST de estados: no marca disponible_adopcion ni muestra éxito', async () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    const historia = crearHistoriaHospitalizada();
    component.historias = [historia];

    component.enviarAAdopcion(historia);
    component.confirmarPublicacionAdopcion({ descripcion: 'Desc', fotos: [crearFoto()] });

    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/historias/10/')).flush({});
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('consultas/?id_historia=10')).flush([]);
    httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/api/adopciones/25/publicar/')).flush({ id: 25 });
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('/animales/estados/')).flush([]);
    httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/animales/estados/'))
      .flush({ mensaje: 'Error registrando estado oficial' }, { status: 500, statusText: 'Server Error' });

    await vi.waitFor(() => expect(swalSpy).toHaveBeenCalledTimes(1));
    expect(historia.ingresa_cba).toBe(true);
    expect(historia.disponible_adopcion).toBe(false);
    expect(tieneAlertaExito()).toBe(false);
    const alerta = swalSpy.mock.calls[0][0] as any;
    expect(alerta.icon).toBe('error');
    expect(alerta.text).toContain('registro del estado oficial');
    expect(alerta.text).toContain('Error registrando estado oficial');
  });

  it('doble clic y doble confirmación: reserva antes de abrir modal, bloquea duplicados y libera si cancela', async () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    const historia = crearHistoriaHospitalizada();
    component.historias = [historia];

    // Primer clic abre el modal y reserva la operación
    component.enviarAAdopcion(historia);
    expect(component.historiaParaPublicar).toBe(historia);

    // Segundo clic inmediato mientras el modal sigue abierto: ignorado
    component.enviarAAdopcion(historia);

    // Usuario cancela → libera la reserva y no hace peticiones
    component.cancelarPublicacionAdopcion();
    expect(component.historiaParaPublicar).toBeNull();
    httpMock.expectNone(() => true);

    // Ahora sí puede volver a abrir el modal y confirmar una sola vez
    const estadoSubject = new Subject<any>();
    const registrarSpy = vi.spyOn(historiaSvc, 'registrarEstadoAnimal').mockReturnValue(estadoSubject.asObservable());

    component.enviarAAdopcion(historia);
    component.confirmarPublicacionAdopcion({ descripcion: 'Confirmado', fotos: [crearFoto()] });
    // Intento concurrente durante el envío
    component.confirmarPublicacionAdopcion({ descripcion: 'Confirmado', fotos: [crearFoto()] });

    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/historias/10/')).flush({});
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('consultas/?id_historia=10')).flush([]);
    httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/api/adopciones/25/publicar/')).flush({ id: 25 });
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('/animales/estados/')).flush([]);

    expect(registrarSpy).toHaveBeenCalledTimes(1);

    estadoSubject.next({ id_estado_animal: 3 });
    estadoSubject.complete();
    await vi.waitFor(() => expect(historia.disponible_adopcion).toBe(true));

    // Reinvocación tras completarse: no repite
    component.enviarAAdopcion(historia);
    expect(registrarSpy).toHaveBeenCalledTimes(1);
  });

  it('reintento después de fallo parcial: conserva pasos exitosos sin repetirlos y omite POST de estado si ya existe en REST', async () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    const historia = crearHistoriaHospitalizada();
    component.historias = [historia];

    // Intento 1: historia, consultas y publicar tienen éxito, pero falla POST de estado
    component.enviarAAdopcion(historia);
    component.confirmarPublicacionAdopcion({ descripcion: 'Desc', fotos: [crearFoto()] });

    httpMock.expectOne(req => req.method === 'PATCH' && req.url.includes('/historias/10/')).flush({});
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('consultas/?id_historia=10')).flush([]);
    httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/api/adopciones/25/publicar/')).flush({ id: 25 });
    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('/animales/estados/')).flush([]);
    httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/animales/estados/'))
      .flush({ mensaje: 'Timeout temporal' }, { status: 503, statusText: 'Service Unavailable' });

    await vi.waitFor(() => expect(swalSpy).toHaveBeenCalledTimes(1));
    expect(tieneAlertaExito()).toBe(false);

    // Intento 2: NO debe repetir PATCH historia, GET/PATCH consultas ni POST publicar; solo verifica/completa estado
    component.enviarAAdopcion(historia);
    component.confirmarPublicacionAdopcion({ descripcion: 'Desc', fotos: [crearFoto()] });

    httpMock.expectNone(req => req.url.includes('/historias/10/'));
    httpMock.expectNone(req => req.url.includes('/consultas/'));
    httpMock.expectNone(req => req.url.includes('/api/adopciones/25/publicar/'));

    httpMock.expectOne(req => req.method === 'GET' && req.url.includes('/animales/estados/')).flush([
      { id_estado_animal: 9, id_animal: 25, nombre_estado: 'Disponible para Adopción', fecha_registro: '2026-11-20T00:00:00Z' }
    ]);
    httpMock.expectNone(req => req.method === 'POST' && req.url.includes('/animales/estados/'));

    await vi.waitFor(() => expect(historia.disponible_adopcion).toBe(true));
    expect(tieneAlertaExito()).toBe(true);
  });

  it('muestra "Retirar de adopción" solo cuando puede_retirar es true para el Veterinario y ejecuta el retiro', async () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    const h = crearHistoriaHospitalizada({ ingresa_cba: false, disponible_adopcion: true });
    component.cargando = false;
    component.mostrarHospitalizados = false;
    component.historias = [h];
    component.mapaCatalogoAdopciones.set(25, { publicacion_id: 9, puede_retirar: false });
    component.aplicarFiltros();
    refrescar();

    expect(fixture.nativeElement.textContent).not.toContain('Retirar de adopción');

    component.mapaCatalogoAdopciones.set(25, { publicacion_id: 9, puede_retirar: true });
    refrescar();
    expect(fixture.nativeElement.textContent).toContain('Retirar de adopción');

    swalSpy.mockResolvedValueOnce({ isConfirmed: true, value: 'Regresó a observación médica' } as any);
    const btnRetirar = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((b) => (b.textContent || '').includes('Retirar de adopción'))!;
    btnRetirar.click();
    await Promise.resolve();

    const reqRetirar = httpMock.expectOne(req => req.method === 'POST' && req.url.includes('/api/adopciones/25/retirar/'));
    expect(reqRetirar.request.body).toEqual({ motivo: 'Regresó a observación médica' });
    reqRetirar.flush({});

    await vi.waitFor(() => expect(h.disponible_adopcion).toBe(false));
    expect(historiaSvc.obtenerEstadoAdopcionLocal(25)?.disponible_adopcion).toBe(false);
    expect(swalSpy).toHaveBeenCalledWith(expect.objectContaining({ toast: true, icon: 'success' }));
  });

  it('recarga historias y catálogo de adopciones al recibir adopcion.catalogo_actualizado', async () => {
    const cargarSpy = component.cargarHistorias as unknown as ReturnType<typeof vi.fn>;
    const llamadasPrevias = cargarSpy.mock.calls.length;
    TestBed.inject(RealtimeEventosService).emitir({
      type: 'event',
      schema_version: '1',
      event_id: 'ev-1',
      event_type: 'adopcion.catalogo_actualizado',
      categoria: 'AS',
      modulo: 'adopciones',
      timestamp: new Date().toISOString(),
      data: {}
    });
    await vi.waitFor(() => expect(cargarSpy.mock.calls.length).toBe(llamadasPrevias + 1), { timeout: 2000 });
  });

  it('cargarCatalogoAdopciones() arma el mapa puede_retirar del Veterinario desde GET /api/adopciones/', () => {
    vi.spyOn(authSvc, 'isVeterinario').mockReturnValue(true);
    component.cargarCatalogoAdopciones();
    httpMock.expectOne(req => req.method === 'GET' && /\/api\/adopciones\/$/.test(req.url.split('?')[0]))
      .flush([{ id: 25, publicacion_id: 9, puede_retirar: true }, { id: 26, publicacion_id: 10, puede_retirar: false }]);
    expect(component.mapaCatalogoAdopciones.get(25)).toEqual({ publicacion_id: 9, puede_retirar: true });
    expect(component.mapaCatalogoAdopciones.get(26)?.puede_retirar).toBe(false);
  });
});
