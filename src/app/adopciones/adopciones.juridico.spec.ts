import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Adopciones } from './adopciones';
import { AuthService } from '../services/auth';

/**
 * Adopciones es solo lectura para todos los roles (Administrador incluido).
 * Administrador y Jurídico ven "Ver solicitudes" con contador de pendientes y enlace al historial.
 */
describe('Adopciones · solo lectura y botón Ver solicitudes', () => {
  const crear = async (rol: 'admin' | 'juridico') => {
    await TestBed.configureTestingModule({
      imports: [Adopciones],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            isAdmin: () => rol === 'admin',
            isJuridico: () => rol === 'juridico'
          }
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(Adopciones);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    for (const peticion of http.match(r => r.method === 'GET' && r.url.includes('/adopciones/'))) {
      peticion.flush([{
        id: 7,
        nombre: 'Max',
        especie: 'Canino',
        raza: 'Mestizo',
        sexo: 'Macho',
        edad: '1 año',
        descripcion: 'Tranquilo',
        imagen: '',
        imagenes: [],
        estado: 'Disponible',
        fecha: '2026-11-20',
        publicacion_id: 31,
        solicitudes_pendientes: 3
      }]);
    }
    fixture.detectChanges();
    return { fixture, http };
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('el Jurídico ve el listado sin Agregar/Editar/Eliminar, sin peticiones no-GET y con Ver solicitudes', async () => {
    const { fixture, http } = await crear('juridico');
    const el = fixture.nativeElement as HTMLElement;
    const texto = el.textContent || '';

    expect(texto).toContain('Max');
    expect(texto).not.toContain('Agregar');
    expect(texto).not.toContain('Editar');
    expect(texto).not.toContain('Eliminar');
    expect(texto).toContain('Ver solicitudes');
    expect(el.querySelector('[data-testid="badge-solicitudes-pendientes"]')?.textContent?.trim()).toBe('3');

    const linkHistorial = Array.from(el.querySelectorAll('a')).find(a => a.textContent?.includes('Historial de publicaciones'));
    expect(linkHistorial?.getAttribute('href')).toBe('/inicio-admin/adopciones/publicaciones');

    const linkSolicitudes = Array.from(el.querySelectorAll('a')).find(a => a.textContent?.includes('Ver solicitudes'));
    expect(linkSolicitudes?.getAttribute('href')).toBe('/inicio-admin/adopciones/publicaciones/31');

    http.expectNone(r => r.method !== 'GET');
    http.verify();
  });

  it('el Administrador tampoco ve Agregar/Editar/Eliminar y sí ve Ver solicitudes', async () => {
    const { fixture, http } = await crear('admin');
    const el = fixture.nativeElement as HTMLElement;
    const texto = el.textContent || '';

    expect(texto).toContain('Max');
    expect(texto).not.toContain('Agregar');
    expect(texto).not.toContain('Editar');
    expect(texto).not.toContain('Eliminar');
    expect(texto).toContain('Ver solicitudes');
    expect(el.querySelector('[data-testid="badge-solicitudes-pendientes"]')?.textContent?.trim()).toBe('3');
    http.expectNone(r => r.method !== 'GET');
    http.verify();
  });
});
