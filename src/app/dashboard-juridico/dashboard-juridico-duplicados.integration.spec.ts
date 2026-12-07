import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { environment } from '../../environments/environment';
import { Peticion } from '../peticion/peticion';
import { AlertaDuplicadoComparacionComponent } from '../peticion/alerta-duplicado-comparacion/alerta-duplicado-comparacion';
import {
  AlertaDuplicadoDetalle,
  AlertaDuplicadoResumen,
  ResolverAlertaDuplicadoResponse
} from '../models/duplicados.model';
import { AlertasDuplicadosService } from '../services/alertas-duplicados.service';
import { AuthService, UserRole } from '../services/auth';
import {
  DashboardJuridicoService,
  ResumenDashboardJuridico
} from '../services/dashboard-juridico.service';
import { DashboardJuridicoComponent } from './dashboard-juridico';

interface RolMockEstado {
  autenticado: boolean;
  id_rol: number;
  rol: string;
}

function crearJwtFalso(payload: Record<string, unknown>): string {
  const encodeBase64Url = (obj: Record<string, unknown>): string => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    for (const b of bytes) {
      bin += String.fromCharCode(b);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  return `${encodeBase64Url({ alg: 'HS256', typ: 'JWT' })}.${encodeBase64Url(payload)}.firma-test`;
}

function crearAuthServiceMock(estadoInicial: RolMockEstado) {
  const estado = signal<RolMockEstado>(estadoInicial);

  const norm = (txt: string) =>
    (txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  const isSuperAdmin = () => estado().autenticado && estado().id_rol === 5;
  const isAdmin = () => estado().autenticado && estado().id_rol === 1 && !isSuperAdmin();
  const isJuridico = () => estado().autenticado && estado().id_rol === 2;
  const isVeterinario = () => estado().autenticado && estado().id_rol === 3;

  return {
    estado,
    isAuthenticated: () => estado().autenticado,
    currentUser: () =>
      estado().autenticado
        ? {
            id_usuario: 99,
            email: 'juridico@vetericano.test',
            nombre: 'Jurídico',
            apellido: 'Vetericano',
            rol: estado().rol,
            id_rol: estado().id_rol
          }
        : null,
    userRole: () => estado().rol,
    isSuperAdmin,
    isAdmin,
    isJuridico,
    isVeterinario,
    hasRole: (allowedRoles: UserRole[]) => {
      const actual = norm(estado().rol);
      if (!estado().autenticado || !actual) return false;
      return allowedRoles.some((r) => {
        const target = norm(String(r));
        if (target === 'super administrador' || target === 'super_administrador') return isSuperAdmin();
        if (target === 'administrador' || target === 'admin') return isAdmin();
        if (target === 'juridico') return isJuridico();
        if (target === 'veterinario') return isVeterinario();
        return actual === target;
      });
    }
  };
}

function crearResumenDashboardMock(): ResumenDashboardJuridico {
  return {
    peticiones: {
      total: 12,
      pendientes: 4,
      enProceso: 5,
      finalizadas: 3,
      urgentes: 2,
      distribucionEstados: { Pendiente: 4, 'En proceso': 5, Finalizada: 3 }
    },
    casosVeterinarios: [
      {
        id_veterinario: 7,
        nombre_completo: 'Dra. Laura Gómez',
        total_asignados: 8,
        pendientes: 2,
        en_proceso: 3,
        finalizadas: 3,
        porcentaje_completado: 38
      }
    ],
    cba: {
      totalIngresadosCBA: 8,
      enObservacion: 3,
      enTratamiento: 2,
      aptosAdopcion: 3,
      adoptadosOtras: 0,
      distribucionEstados: { 'En Observación': 3, 'En Tratamiento': 2, 'Apto Adopción': 3 },
      ultimosIngresos: []
    }
  };
}

function crearAlertaMock(overrides: Partial<AlertaDuplicadoResumen> = {}): AlertaDuplicadoResumen {
  const menorId = overrides.peticion_menor_id ?? 101;
  const mayorId = overrides.peticion_mayor_id ?? 205;

  return {
    id_alerta: 10,
    estado_revision: 'PENDIENTE',
    peticion_menor_id: menorId,
    peticion_mayor_id: mayorId,
    peticion_origen_id: mayorId,
    peticion_principal_id: null,
    similitud_texto: 0.87,
    coincidencia_texto: true,
    distancia_metros: 30,
    coincidencia_gps: true,
    distancia_hamming: 2,
    similitud_imagen: 0.94,
    coincidencia_imagen: true,
    score_combinado: 0.9,
    criterios_coincidencia: ['texto', 'gps', 'imagen'],
    origen_deteccion: 'REGISTRO_PETICION',
    observacion_revision: null,
    revisado_por: null,
    fecha_revision: null,
    fecha_creacion: '2026-11-14T08:00:00Z',
    fecha_actualizacion: '2026-11-14T08:00:00Z',
    peticion_menor: {
      id_peticion: menorId,
      numero_radicado: `RAD-PET-${menorId}`,
      codigo: `RAD-PET-${menorId}`,
      tipo: { id_tipo: 2, nombre: 'Maltrato animal' },
      estado: { id_estado: 1, nombre: 'Pendiente' },
      ubicacion: { id_ubicacion: menorId, direccion: 'Calle 10 # 5-20', latitud: 4.6, longitud: -74.08 },
      descripcion: 'Reporte original de maltrato.',
      prioridad: 'Alta',
      fecha: '2026-11-14T07:00:00Z',
      foto: null,
      fotos: [],
      total_fotos: 0,
      asignacion: { asignada: false, asignado_a: null, asignado_por: null, fecha_asignacion: null }
    },
    peticion_mayor: {
      id_peticion: mayorId,
      numero_radicado: `RAD-PET-${mayorId}`,
      codigo: `RAD-PET-${mayorId}`,
      tipo: { id_tipo: 2, nombre: 'Maltrato animal' },
      estado: { id_estado: 1, nombre: 'Pendiente' },
      ubicacion: { id_ubicacion: mayorId, direccion: 'Calle 10 # 5-24', latitud: 4.6001, longitud: -74.0801 },
      descripcion: 'Segundo reporte coincidente.',
      prioridad: 'Alta',
      fecha: '2026-11-14T08:00:00Z',
      foto: null,
      fotos: [],
      total_fotos: 0,
      asignacion: { asignada: false, asignado_a: null, asignado_por: null, fecha_asignacion: null }
    },
    ...overrides
  };
}

function crearDetalleMock(alerta: AlertaDuplicadoResumen): AlertaDuplicadoDetalle {
  return {
    ...alerta,
    peticion_menor: alerta.peticion_menor
      ? { ...alerta.peticion_menor, evidencias: [], es_peticion_origen: false, es_peticion_principal: false }
      : null,
    peticion_mayor: alerta.peticion_mayor
      ? { ...alerta.peticion_mayor, evidencias: [], es_peticion_origen: true, es_peticion_principal: false }
      : null,
    comparacion: {
      peticion_menor_id: alerta.peticion_menor_id,
      peticion_mayor_id: alerta.peticion_mayor_id,
      mismo_tipo: true,
      mismo_estado: true,
      ambas_asignadas: false,
      mismo_veterinario_asignado: false,
      diferencia_tiempo_horas: 1,
      metricas: {
        similitud_texto: alerta.similitud_texto,
        coincidencia_texto: alerta.coincidencia_texto,
        distancia_metros: alerta.distancia_metros,
        coincidencia_gps: alerta.coincidencia_gps,
        distancia_hamming: alerta.distancia_hamming,
        similitud_imagen: alerta.similitud_imagen,
        coincidencia_imagen: alerta.coincidencia_imagen,
        score_combinado: alerta.score_combinado,
        criterios_coincidencia: alerta.criterios_coincidencia
      }
    }
  };
}

describe('Integración Etapa 5: Dashboard Jurídico + Alertas de Duplicados', () => {
  const basePeticionesUrl = environment.apiUrlPeticiones.replace(/\/+$/, '');
  let httpMock: HttpTestingController;
  let authMock: ReturnType<typeof crearAuthServiceMock>;
  let dashboardServiceMock: { obtenerDatosDashboard: ReturnType<typeof vi.fn> };
  let router: Router;
  let storageStore: Map<string, string>;

  function configurarToken(rolEstado: RolMockEstado): void {
    authMock.estado.set(rolEstado);
    if (!rolEstado.autenticado) {
      localStorage.removeItem('token');
      localStorage.removeItem('user_session');
      return;
    }
    const jwt = crearJwtFalso({
      id_usuario: 99,
      email: 'juridico@vetericano.test',
      id_rol: rolEstado.id_rol,
      rol: rolEstado.rol
    });
    localStorage.setItem('token', jwt);
    localStorage.setItem(
      'user_session',
      JSON.stringify({ id_usuario: 99, id_rol: rolEstado.id_rol, rol: rolEstado.rol })
    );
  }

  beforeEach(() => {
    storageStore = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      get length() {
        return storageStore.size;
      },
      clear: () => storageStore.clear(),
      getItem: (key: string) => storageStore.get(key) ?? null,
      key: (index: number) => Array.from(storageStore.keys())[index] ?? null,
      removeItem: (key: string) => {
        storageStore.delete(key);
      },
      setItem: (key: string, value: string) => {
        storageStore.set(key, String(value));
      }
    } satisfies Storage);

    vi.spyOn(Swal, 'fire').mockResolvedValue({
      isConfirmed: true,
      isDenied: false,
      isDismissed: false
    } as any);

    authMock = crearAuthServiceMock({ autenticado: true, id_rol: 2, rol: 'Jurídico' });
    configurarToken({ autenticado: true, id_rol: 2, rol: 'Jurídico' });

    dashboardServiceMock = {
      obtenerDatosDashboard: vi.fn(() => of(crearResumenDashboardMock()))
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [DashboardJuridicoComponent, Peticion],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'inicio-admin/dashboard-juridico', component: DashboardJuridicoComponent },
          { path: 'inicio-admin/peticion', component: Peticion },
          { path: '**', redirectTo: 'inicio-admin/dashboard-juridico' }
        ]),
        { provide: AuthService, useValue: authMock },
        { provide: DashboardJuridicoService, useValue: dashboardServiceMock },
        AlertasDuplicadosService
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    try {
      httpMock?.verify();
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      if (typeof document !== 'undefined') {
        document.body.style.overflow = '';
      }
      TestBed.resetTestingModule();
    }
  });

  it('no debe renderizar tarjetas ni lista de duplicados en Dashboard Jurídico ni consultar /duplicados/alertas/ (roles 1 y 2)', () => {
    // 1. Jurídico (rol 2)
    const fixtureJuridico = TestBed.createComponent(DashboardJuridicoComponent);
    fixtureJuridico.detectChanges();

    httpMock.expectNone((r) => r.url.toLowerCase().includes('duplicad'));

    const pageText = fixtureJuridico.nativeElement.textContent as string;
    expect(pageText).toContain('Flujo de Peticiones');
    expect(pageText).toContain('12');
    expect(pageText).toContain('Dra. Laura Gómez');
    expect(pageText).toContain('Atención Urgente');

    expect(fixtureJuridico.debugElement.query(By.css('[data-testid="dashboard-juridico-duplicados"]'))).toBeNull();
    expect(fixtureJuridico.debugElement.query(By.css('[data-testid="tarjeta-duplicados-pendientes"]'))).toBeNull();
    expect(fixtureJuridico.debugElement.query(By.css('[data-testid="resumen-duplicados-confirmados"]'))).toBeNull();
    expect(fixtureJuridico.debugElement.query(By.css('[data-testid="resumen-duplicados-descartados"]'))).toBeNull();
    expect(fixtureJuridico.debugElement.query(By.css('[data-testid="lista-alertas-duplicados-recientes"]'))).toBeNull();
    expect(fixtureJuridico.debugElement.query(By.css('[data-testid="btn-ver-todas-alertas-duplicados"]'))).toBeNull();
    fixtureJuridico.destroy();

    // 2. Administrador (rol 1)
    configurarToken({ autenticado: true, id_rol: 1, rol: 'Administrador' });
    const fixtureAdmin = TestBed.createComponent(DashboardJuridicoComponent);
    fixtureAdmin.detectChanges();
    httpMock.expectNone((r) => r.url.toLowerCase().includes('duplicad'));
    expect(fixtureAdmin.debugElement.query(By.css('[data-testid="dashboard-juridico-duplicados"]'))).toBeNull();
    fixtureAdmin.destroy();
  });

  it('debe mantener navegación hacia Peticiones y gestionar duplicados con comparador desde ?vista=duplicados&alerta=42 (rol 2)', async () => {
    const alerta42 = crearAlertaMock({ id_alerta: 42, peticion_menor_id: 201, peticion_mayor_id: 202 });
    const fixture = TestBed.createComponent(DashboardJuridicoComponent);
    fixture.detectChanges();

    httpMock.expectNone((r) => r.url.toLowerCase().includes('duplicad'));
    expect(fixture.debugElement.query(By.css('[data-testid="btn-ver-todas-alertas-duplicados"]'))).toBeNull();

    // El botón rápido de urgencias sigue navegando al módulo Peticiones
    const navSpy = vi.spyOn(router, 'navigate');
    fixture.componentInstance.irAGestionPeticiones();
    await navSpy.mock.results[0]?.value;
    expect(navSpy).toHaveBeenCalledWith(['/inicio-admin/peticion'], {
      queryParams: { tab: 'peticiones' }
    });
    expect(router.url).toBe('/inicio-admin/peticion?tab=peticiones');

    // La gestión completa de duplicados (bandeja, comparador y resolución) funciona en Peticiones
    await router.navigateByUrl('/inicio-admin/peticion?vista=duplicados&alerta=42');
    const peticionFixture = TestBed.createComponent(Peticion);
    peticionFixture.detectChanges();

    for (const r of httpMock.match((req) => req.method === 'GET' && !req.url.includes('duplicad'))) {
      r.flush([]);
    }
    for (const r of httpMock.match((req) => req.method === 'GET' && req.url === `${basePeticionesUrl}/duplicados/alertas/`)) {
      r.flush({
        count: 1,
        page: 1,
        page_size: r.request.params.get('page_size') === '100' ? 100 : 10,
        total_pages: 1,
        resumen: { PENDIENTE: 1, CONFIRMADO: 0, DESCARTADO: 0, total: 1 },
        results: [alerta42]
      });
    }
    httpMock
      .expectOne((req) => req.method === 'GET' && req.url === `${basePeticionesUrl}/duplicados/alertas/42/`)
      .flush(crearDetalleMock(alerta42));
    peticionFixture.detectChanges();

    expect(peticionFixture.componentInstance.vistaModulo).toBe('duplicados');
    expect(peticionFixture.componentInstance.alertaComparacionId).toBe(42);
    expect(peticionFixture.debugElement.query(By.directive(AlertaDuplicadoComparacionComponent))).toBeTruthy();

    // Resolver alerta #42 mediante AlertasDuplicadosService actualiza el resumen reactivo para Peticiones/sidebar
    const service = TestBed.inject(AlertasDuplicadosService);
    const alerta42Resuelta = { ...alerta42, estado_revision: 'DESCARTADO' as const };
    let completado = false;
    service.resolverAlerta(42, { estado_revision: 'DESCARTADO' }).subscribe(() => {
      completado = true;
    });
    const resolverResp: ResolverAlertaDuplicadoResponse = {
      mensaje: 'Alerta descartada.',
      cambiada: true,
      estado_anterior: 'PENDIENTE',
      estado_nuevo: 'DESCARTADO',
      alerta: crearDetalleMock(alerta42Resuelta)
    };
    httpMock
      .expectOne((r) => r.method === 'POST' && r.url === `${basePeticionesUrl}/duplicados/alertas/42/resolver/`)
      .flush(resolverResp);
    expect(completado).toBe(true);
    expect(service.totalPendientes()).toBe(0);
    expect(service.resumen().DESCARTADO).toBe(1);
  });

  it('debe manejar carga y error de métricas del Dashboard Jurídico sin peticiones pendientes ni UI de duplicados', () => {
    dashboardServiceMock.obtenerDatosDashboard.mockReturnValueOnce(
      throwError(() => new Error('Backend métricas caído'))
    );

    const fixture = TestBed.createComponent(DashboardJuridicoComponent);
    fixture.detectChanges();

    httpMock.expectNone((r) => r.url.toLowerCase().includes('duplicad'));
    expect(fixture.componentInstance.errorCarga).toContain('No se pudieron sincronizar');
    expect(fixture.debugElement.query(By.css('[data-testid="cargando-duplicados-dashboard"]'))).toBeNull();
    expect(fixture.debugElement.query(By.css('[data-testid="error-duplicados-dashboard"]'))).toBeNull();
    expect(fixture.debugElement.query(By.css('[data-testid="sin-alertas-duplicados-dashboard"]'))).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Atención Urgente');

    // Reintentar sincroniza métricas sin consultar duplicados
    const btnReintentar = fixture.debugElement
      .queryAll(By.css('button'))
      .find((b) => (b.nativeElement.textContent as string).includes('Reintentar'));
    expect(btnReintentar).toBeTruthy();
    btnReintentar!.nativeElement.click();
    fixture.detectChanges();

    httpMock.expectNone((r) => r.url.toLowerCase().includes('duplicad'));
    expect(fixture.componentInstance.errorCarga).toBe('');
    expect(fixture.nativeElement.textContent).toContain('Flujo de Peticiones');
    expect(fixture.nativeElement.textContent).toContain('12');
  });

  it('debe omitir HTTP y sección de duplicados en Dashboard Jurídico para todos los roles (1, 2, 3, 5) sin afectar caché compartida de Peticiones', () => {
    // 1. Veterinario (rol 3)
    configurarToken({ autenticado: true, id_rol: 3, rol: 'Veterinario' });
    const fixtureVet = TestBed.createComponent(DashboardJuridicoComponent);
    fixtureVet.detectChanges();
    expect(fixtureVet.debugElement.query(By.css('[data-testid="dashboard-juridico-duplicados"]'))).toBeNull();
    httpMock.expectNone((r) => r.url.toLowerCase().includes('duplicad'));
    fixtureVet.destroy();

    // 2. Super Administrador (rol 5)
    configurarToken({ autenticado: true, id_rol: 5, rol: 'Super Administrador' });
    const fixtureSuper = TestBed.createComponent(DashboardJuridicoComponent);
    fixtureSuper.detectChanges();
    expect(fixtureSuper.debugElement.query(By.css('[data-testid="dashboard-juridico-duplicados"]'))).toBeNull();
    httpMock.expectNone((r) => r.url.toLowerCase().includes('duplicad'));
    fixtureSuper.destroy();

    // 3. Jurídico (rol 2) con índice cacheado en AlertasDuplicadosService: montar Dashboard Jurídico no dispara HTTP ni altera el índice compartido
    configurarToken({ autenticado: true, id_rol: 2, rol: 'Jurídico' });
    const service = TestBed.inject(AlertasDuplicadosService);
    const alertaCache = crearAlertaMock({ id_alerta: 88, peticion_menor_id: 501, peticion_mayor_id: 502 });
    service.cargarIndiceAlertas({ page_size: 100 }, false).subscribe();
    httpMock
      .expectOne((r) => r.method === 'GET' && r.url === `${basePeticionesUrl}/duplicados/alertas/`)
      .flush({
        count: 1,
        page: 1,
        page_size: 100,
        total_pages: 1,
        resumen: { PENDIENTE: 1, CONFIRMADO: 0, DESCARTADO: 0, total: 1 },
        results: [alertaCache]
      });

    const fixtureJur = TestBed.createComponent(DashboardJuridicoComponent);
    fixtureJur.detectChanges();
    httpMock.expectNone((r) => r.url.toLowerCase().includes('duplicad'));
    expect(fixtureJur.debugElement.query(By.css('[data-testid="alerta-reciente-88"]'))).toBeNull();
    expect(service.totalPendientes()).toBe(1);
    expect(service.tienePosibleDuplicadoPendiente(501)).toBe(true);
  });
});
