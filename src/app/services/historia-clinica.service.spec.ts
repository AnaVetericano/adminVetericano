import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HistoriaClinicaService } from './historia-clinica.service';

describe('HistoriaClinicaService', () => {
  let service: HistoriaClinicaService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(HistoriaClinicaService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    try {
      httpMock.verify();
    } finally {
      localStorage.clear();
      sessionStorage.clear();
      TestBed.resetTestingModule();
    }
  });

  it('el fallback secuencial tras fallar expediente-completo nunca solicita historias/?id_animal=undefined cuando falta id_animal', () => {
    for (const idInvalido of [undefined, null, Number.NaN, 0, '']) {
      let respuesta: any;
      service.crearExpedienteCompleto({
        id_animal: idInvalido,
        animal: { nombre: 'Toby', especie: 'Canino' },
        motivoConsulta: 'Ingreso de paciente',
        hoja3: { ingresaCBA: 'NO' }
      }).subscribe(resp => (respuesta = resp));

      const reqExpediente = httpMock.expectOne(
        r => r.method === 'POST' && r.url.endsWith('/expediente-completo/')
      );
      reqExpediente.flush({ detail: 'Error de validación' }, { status: 400, statusText: 'Bad Request' });

      httpMock.expectNone(r => r.urlWithParams.includes('id_animal=undefined'));
      httpMock.expectNone(
        r => r.method === 'GET' && r.url.endsWith('/historias/') && r.urlWithParams.includes('id_animal=')
      );

      const reqHistoria = httpMock.expectOne(
        r => r.method === 'POST' && r.url.endsWith('/historias/')
      );
      reqHistoria.flush({ id_historia: 55 });

      const reqConsulta = httpMock.expectOne(
        r => r.method === 'POST' && r.url.endsWith('/consultas/')
      );
      reqConsulta.flush({ id_consulta: 77 });

      expect(respuesta).toEqual({ id_historia: 55, id_consulta: 77 });
    }
  });

  it('el fallback secuencial consulta historias/?id_animal=<id> cuando id_animal es un número positivo', () => {
    let respuesta: any;
    service.crearExpedienteCompleto({
      id_animal: 42,
      animal: { id_animal: 42, nombre: 'Luna', especie: 'Canino' },
      motivoConsulta: 'Control clínico',
      hoja3: { ingresaCBA: 'NO' }
    }).subscribe(resp => (respuesta = resp));

    const reqExpediente = httpMock.expectOne(
      r => r.method === 'POST' && r.url.endsWith('/expediente-completo/')
    );
    reqExpediente.flush({ detail: 'Error temporal' }, { status: 500, statusText: 'Server Error' });

    const reqGetHistorias = httpMock.expectOne(
      r => r.method === 'GET' && r.urlWithParams.endsWith('/historias/?id_animal=42')
    );
    reqGetHistorias.flush([]);

    const reqPostHistoria = httpMock.expectOne(
      r => r.method === 'POST' && r.url.endsWith('/historias/')
    );
    reqPostHistoria.flush({ id_historia: 88 });

    const reqPostConsulta = httpMock.expectOne(
      r => r.method === 'POST' && r.url.endsWith('/consultas/')
    );
    reqPostConsulta.flush({ id_consulta: 99 });

    expect(respuesta).toEqual({ id_historia: 88, id_consulta: 99 });
  });
});
