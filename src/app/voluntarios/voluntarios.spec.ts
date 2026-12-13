import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach } from 'vitest';

import { Voluntarios } from './voluntarios';

describe('Voluntarios', () => {
  let component: Voluntarios;
  let fixture: ComponentFixture<Voluntarios>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Voluntarios],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Voluntarios);
    component = fixture.componentInstance;
    fixture.detectChanges();
    let pendientes = httpMock.match((r) => r.method === 'GET');
    while (pendientes.length > 0) {
      for (const req of pendientes) {
        req.flush([]);
      }
      await fixture.whenStable();
      pendientes = httpMock.match((r) => r.method === 'GET');
    }
  });

  afterEach(() => {
    try {
      httpMock.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
