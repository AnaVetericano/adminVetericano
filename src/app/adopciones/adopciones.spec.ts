import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Adopciones } from './adopciones';
import { AuthService } from '../services/auth';

describe('Adopciones', () => {
  let component: Adopciones;
  let fixture: ComponentFixture<Adopciones>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Adopciones],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { isAdmin: () => true, isJuridico: () => false }
        }
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Adopciones);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('carga el catálogo paginado y muestra foto, especie, raza, edad, sexo, descripción y fecha', () => {
    const req = httpMock.expectOne(r => r.method === 'GET' && r.url.includes('/api/adopciones/'));
    req.flush({
      results: [
        {
          id: 12,
          nombre: 'Toby',
          especie: 'Canino',
          raza: 'Labrador',
          sexo: 'Macho',
          edad: '3 años',
          descripcion: 'Muy juguetón',
          imagen: 'https://cdn.example/toby.jpg',
          imagenes: ['https://cdn.example/toby-1.jpg'],
          estado: 'Disponible',
          fecha: '2026-11-25',
          publicacion_id: 77,
          puede_retirar: false,
          solicitudes_pendientes: 4
        }
      ]
    });
    fixture.detectChanges();

    const texto = fixture.nativeElement.textContent || '';
    expect(texto).toContain('Toby');
    expect(texto).toContain('Canino');
    expect(texto).toContain('Labrador');
    expect(texto).toContain('3 años');
    expect(texto).toContain('Macho');
    expect(texto).toContain('Muy juguetón');
    expect(texto).toContain('2026-11-25');
    expect(texto).toContain('Historial de publicaciones');
    expect(component.pets[0].imagen).toBe('https://cdn.example/toby-1.jpg');

    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.src).toContain('toby-1.jpg');
  });
});
