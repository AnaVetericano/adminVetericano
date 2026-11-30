import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { HistoriaClinicaService } from './historia-clinica.service';

/**
 * Atenciones clínicas por veterinario: la atención se registra en el backend SOLO al guardar
 * correctamente una consulta nueva. Abrir/preparar la consulta no hace peticiones. La clave de
 * idempotencia por paciente acompaña el POST principal, sus reintentos y el fallback secuencial,
 * y se libera cuando el guardado termina con éxito.
 * (Las URLs son las del environment; HttpTestingController nunca envía peticiones reales.)
 */
describe('HistoriaClinicaService - atenciones clínicas', () => {
  let service: HistoriaClinicaService;
  let httpMock: HttpTestingController;
  const urlExpediente = environment.apiUrlExpedienteCompleto;
  const urlHistorias = environment.apiUrlHistorias;
  const urlConsultas = environment.apiUrlConsultas;

  beforeEach(() => {
    sessionStorage.removeItem('vetericano_atenciones_activas');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(HistoriaClinicaService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    sessionStorage.removeItem('vetericano_atenciones_activas');
  });

  it('preparar la consulta nueva no hace ninguna petición y reutiliza la clave al recargar', () => {
    const clave = service.prepararAtencion(7);
    expect(String(clave)).toMatch(/^web-/);
    expect(service.prepararAtencion(7)).toBe(clave);
    httpMock.expectNone(() => true);
  });

  it('nuevaClaveAtencion (decisión explícita de otra consulta) genera una clave distinta sin peticiones', () => {
    const clave = service.prepararAtencion(8);
    const otra = service.nuevaClaveAtencion(8);
    expect(otra).not.toBe(clave);
    expect(service.obtenerAtencionActiva(8)?.clave).toBe(otra);
    httpMock.expectNone(() => true);
  });

  it('crearExpedienteCompleto envía la clave del paciente y la libera al guardar con éxito', () => {
    const clave = service.prepararAtencion(5);
    service.crearExpedienteCompleto({ id_animal: 5, motivoConsulta: 'Control' }).subscribe();
    const req = httpMock.expectOne(urlExpediente);
    expect(req.request.body.clave_atencion).toBe(clave);
    expect(req.request.body.id_veterinario).toBeUndefined();
    req.flush({ status: 'success', id_animal: 5, historia_id: 3, consulta_id: 11 }, { status: 201, statusText: 'Created' });

    expect(service.obtenerAtencionActiva(5)).toBeNull();
    // La siguiente consulta nueva del mismo animal usa otra clave (otra atención al guardarse)
    expect(service.prepararAtencion(5)).not.toBe(clave);
  });

  it('si el guardado y el fallback fallan, la clave se conserva para el reintento', () => {
    const clave = service.prepararAtencion(6);
    service.crearExpedienteCompleto({ id_animal: 6, motivoConsulta: 'Control' }).subscribe({ error: () => {} });

    const principal = httpMock.expectOne(urlExpediente);
    expect(principal.request.body.clave_atencion).toBe(clave);
    principal.flush({ detail: 'timeout' }, { status: 504, statusText: 'Gateway Timeout' });

    httpMock.expectOne((r) => r.method === 'GET' && r.url.startsWith(urlHistorias)).flush([{ id_historia: 4 }]);
    httpMock.expectOne((r) => r.method === 'PATCH' && r.url === `${urlHistorias}4/`).flush({ id_historia: 4 });

    const postCons = httpMock.expectOne((r) => r.method === 'POST' && r.url === urlConsultas);
    expect(postCons.request.body.clave_atencion).toBe(clave);
    expect(postCons.request.body.id_historia).toBe(4);
    postCons.flush({ detail: 'error' }, { status: 500, statusText: 'Server Error' });

    expect(service.obtenerAtencionActiva(6)?.clave).toBe(clave);
  });

  it('el fallback secuencial exitoso reutiliza la misma clave y la libera', () => {
    const clave = service.prepararAtencion(12);
    service.crearExpedienteCompleto({ id_animal: 12, motivoConsulta: 'Control' }).subscribe();
    httpMock.expectOne(urlExpediente).flush({}, { status: 502, statusText: 'Bad Gateway' });
    httpMock.expectOne((r) => r.method === 'GET' && r.url.startsWith(urlHistorias)).flush([{ id_historia: 2 }]);
    httpMock.expectOne((r) => r.method === 'PATCH').flush({ id_historia: 2 });
    const postCons = httpMock.expectOne((r) => r.method === 'POST' && r.url === urlConsultas);
    expect(postCons.request.body.clave_atencion).toBe(clave);
    postCons.flush({ id_consulta: 30 }, { status: 201, statusText: 'Created' });
    expect(service.obtenerAtencionActiva(12)).toBeNull();
  });

  it('un paciente nuevo sin id usa un contexto propio que se puede reiniciar', () => {
    const clave = service.prepararAtencion(null);
    expect(service.prepararAtencion(undefined)).toBe(clave);
    service.finalizarAtencionLocal(null);
    expect(service.prepararAtencion(null)).not.toBe(clave);
  });
});
