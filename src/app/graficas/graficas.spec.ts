import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach } from 'vitest';

import { Graficas } from './graficas';

describe('Graficas', () => {
  let component: Graficas;
  let fixture: ComponentFixture<Graficas>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Graficas],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Graficas);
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
