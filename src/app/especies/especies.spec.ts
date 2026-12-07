import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach } from 'vitest';

import { Especies } from './especies';

describe('Especies', () => {
  let component: Especies;
  let fixture: ComponentFixture<Especies>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Especies],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Especies);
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
