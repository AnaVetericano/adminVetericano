import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, vi } from 'vitest';
import Swal from 'sweetalert2';
import { environment } from '../../environments/environment';
import { InicioDeSesionAdministradorComponent } from './inicio-de-sesion-administrador';

const URL_LOGIN_PRINCIPAL = `${environment.apiUrl}/login/`;
const URL_LOGIN_LOCAL = 'http://127.0.0.1:8000/api/usuarios/login/';

function crearJwtAdmin(): string {
  const b64 = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    user_id: 1,
    id_usuario: 1,
    id_rol: 1,
    rol: 'Administrador',
    nombre_rol: 'Administrador',
    email: 'admin@test.local',
    exp: 1999999999,
  })}.firma`;
}

describe('InicioDeSesionAdministradorComponent', () => {
  let component: InicioDeSesionAdministradorComponent;
  let fixture: ComponentFixture<InicioDeSesionAdministradorComponent>;
  let httpMock: HttpTestingController;
  let swalSpy: ReturnType<typeof vi.spyOn>;

  const debeUsarFallbackLocal = (): boolean =>
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    environment.apiUrl.includes('railway.app');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InicioDeSesionAdministradorComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(InicioDeSesionAdministradorComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    swalSpy = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true } as any);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('muestra error de conexión cuando el servidor no responde (status 0)', async () => {
    component.usuario = { email: 'admin@test.local', password: 'Password123!' };
    component.login();

    const req = httpMock.expectOne(URL_LOGIN_PRINCIPAL);
    req.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

    if (debeUsarFallbackLocal()) {
      const reqLocal = httpMock.expectOne(URL_LOGIN_LOCAL);
      reqLocal.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    }

    await vi.waitFor(() => expect(swalSpy).toHaveBeenCalled());
    const arg = swalSpy.mock.calls[0][0] as any;
    expect(arg.title).toBe('Error de conexión');
  });

  it('muestra error del servidor ante HTTP 500', async () => {
    component.usuario = { email: 'admin@test.local', password: 'Password123!' };
    component.login();

    const req = httpMock.expectOne(URL_LOGIN_PRINCIPAL);
    req.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });

    if (debeUsarFallbackLocal()) {
      const reqLocal = httpMock.expectOne(URL_LOGIN_LOCAL);
      reqLocal.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });
    }

    await vi.waitFor(() => expect(swalSpy).toHaveBeenCalled());
    const arg = swalSpy.mock.calls[0][0] as any;
    expect(arg.title).toBe('Error del servidor');
  });

  it('muestra credenciales inválidas ante HTTP 400 sin ejecutar fallback local', async () => {
    component.usuario = { email: 'admin@test.local', password: 'Wrong' };
    component.login();

    const req = httpMock.expectOne(URL_LOGIN_PRINCIPAL);
    req.flush({ detail: 'Correo o contraseña incorrectos.' }, { status: 400, statusText: 'Bad Request' });
    httpMock.expectNone(URL_LOGIN_LOCAL);

    await vi.waitFor(() => expect(swalSpy).toHaveBeenCalled());
    const arg = swalSpy.mock.calls[0][0] as any;
    expect(arg.title).toBe('Credenciales inválidas');
    expect(arg.text).toBe('Correo o contraseña incorrectos.');
  });

  it('si Railway responde 404/500/0 en localhost y el backend local responde 200, completa el login con el fallback local', async () => {
    if (!debeUsarFallbackLocal()) {
      return;
    }

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const token = crearJwtAdmin();

    component.usuario = { email: 'admin@test.local', password: 'Password123!' };
    component.login();

    const req = httpMock.expectOne(URL_LOGIN_PRINCIPAL);
    req.flush('Not Found', { status: 404, statusText: 'Not Found' });

    const reqLocal = httpMock.expectOne(URL_LOGIN_LOCAL);
    reqLocal.flush({
      tokens: { access: token, refresh: 'refresh-local' },
      id_usuario: 1,
      id_rol: 1,
      rol: 'Administrador',
      email: 'admin@test.local',
    });

    await vi.waitFor(() => expect(navigateSpy).toHaveBeenCalledWith(['/inicio-admin/graficas']));
    expect(localStorage.getItem('token')).toBe(token);
  });
});