import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach } from 'vitest';

import { UsuariosRoles } from './usuarios-roles';

describe('UsuariosRoles', () => {
  let component: UsuariosRoles;
  let fixture: ComponentFixture<UsuariosRoles>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UsuariosRoles],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsuariosRoles);
    component = fixture.componentInstance;
    fixture.detectChanges();

    for (const req of httpMock.match((r) => r.method === 'GET')) {
      req.flush([]);
    }

    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
