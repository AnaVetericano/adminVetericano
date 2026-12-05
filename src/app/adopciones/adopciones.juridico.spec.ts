import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Adopciones } from './adopciones';
import { AuthService } from '../services/auth';

/**
 * El Jurídico consulta Adopciones en modo lectura: el backend solo permite escrituras al
 * Administrador, así que el panel no debe ofrecer agregar, editar ni retirar.
 */
describe('Adopciones · Jurídico en modo consulta', () => {
  const crear = async (esAdmin: boolean) => {
    await TestBed.configureTestingModule({
      imports: [Adopciones],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { isAdmin: () => esAdmin } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(Adopciones);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    for (const peticion of http.match(r => r.method === 'GET' && r.url.includes('/adopciones/'))) {
      peticion.flush([{ id: 7, nombre: 'Max', raza: 'Mestizo', descripcion: 'Tranquilo',
        imagen: '', estado: 'Disponible', fecha: '2026-11-20' }]);
    }
    fixture.detectChanges();
    return { fixture, http };
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('el Jurídico ve el listado sin botones de gestión', async () => {
    const { fixture } = await crear(false);
    const texto = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(texto).toContain('Max');
    expect(texto).not.toContain('Agregar animal de compañía');
    expect(texto).not.toContain('Editar');
    expect(texto).not.toContain('Eliminar');
  });

  it('el Jurídico no puede abrir el modal ni disparar escrituras', async () => {
    const { fixture, http } = await crear(false);
    const c = fixture.componentInstance;
    c.openModal(0);
    expect(c.isModalOpen).toBe(false);
    c.currentPet = { nombre: 'X', raza: 'Y', imagen: 'https://x', descripcion: 'Z', estado: 'Disponible', fecha: '' };
    c.savePet();
    c.deletePet(0);
    http.expectNone(r => r.method !== 'GET');
  });

  it('el Administrador conserva los botones de gestión', async () => {
    const { fixture } = await crear(true);
    const texto = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(texto).toContain('Agregar animal de compañía');
    expect(texto).toContain('Editar');
    expect(texto).toContain('Eliminar');
  });
});
