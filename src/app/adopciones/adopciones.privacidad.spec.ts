import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Adopciones } from './adopciones';

/**
 * Adopciones: el listado muestra exclusivamente lo que devuelve GET /api/adopciones/
 * sin mezclar datos locales de localStorage ni notas clínicas antiguas.
 */
describe('Adopciones · solo datos del backend (sin caché local)', () => {
  const NOTA_CLINICA = 'NOTA CLINICA PRIVADA: fractura tratada con antibiótico';

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('vetericano_adopciones_sync_map', JSON.stringify({
      '25': { nombre: 'Luna', descripcion: NOTA_CLINICA, disponible_adopcion: true, estado: 'Disponible' },
      '99': { nombre: 'FantasmaLocal', descripcion: 'Solo local', disponible_adopcion: true, estado: 'Disponible' },
    }));
    await TestBed.configureTestingModule({
      imports: [Adopciones],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('ignora la caché local y renderiza únicamente lo devuelto por GET /api/adopciones/', () => {
    const componente = TestBed.createComponent(Adopciones).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    componente.loadPets();
    for (const peticion of http.match(r => r.method === 'GET' && r.url.includes('/adopciones/'))) {
      peticion.flush([{
        id: 25,
        nombre: 'Luna',
        especie: 'Canino',
        raza: 'Mestizo',
        sexo: 'Hembra',
        edad: '2 años',
        descripcion: 'Juguetona y sociable',
        imagen: '',
        imagenes: [],
        estado: 'Disponible',
        fecha: '2026-11-20',
        publicacion_id: 5
      }]);
    }
    const luna = componente.pets.find(p => Number(p.id) === 25);
    expect(luna).toBeTruthy();
    expect(luna!.descripcion).toBe('Juguetona y sociable');
    expect(componente.pets.find(p => p.nombre === 'FantasmaLocal')).toBeUndefined();
    expect(JSON.stringify(componente.pets)).not.toContain(NOTA_CLINICA);
    http.verify();
  });
});
