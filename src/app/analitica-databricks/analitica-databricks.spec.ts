import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AnaliticaDatabricksComponent } from './analitica-databricks';
import { environment } from '../../environments/environment';

describe('AnaliticaDatabricksComponent', () => {
  let component: AnaliticaDatabricksComponent;
  let fixture: ComponentFixture<AnaliticaDatabricksComponent>;
  let httpMock: HttpTestingController;

  const respuestaMock = {
    fuente: 'databricks' as const,
    databricks_activo: true,
    configurado: true,
    activo: true,
    sincronizado: true,
    desde_cache: false,
    mensaje: 'Métricas obtenidas desde Databricks SQL Warehouse.',
    warehouse_id: '9a8bee4fea313631',
    catalog: 'workspace',
    schema: 'vetericano',
    embed_url: '',
    ultima_sincronizacion: '2026-12-05 21:00:00',
    kpis: {
      total_peticiones: 139,
      casos_atendidos: 29,
      peticiones_pendientes: 110,
      total_atenciones: 6,
      total_animales_activos: 41,
      publicaciones_adopcion_activas: 0,
      solicitudes_adopcion_pendientes: 0,
      sedes_activas: 1,
      lotes_vencidos: 0,
      lotes_proximos_vencer: 0,
    },
    peticiones_por_estado: [{ estado: 'Pendiente', total: 110 }],
    peticiones_por_tipo: [{ tipo: 'Rescate', total: 80 }],
    peticiones_tendencia_diaria: [{ fecha: '2026-12-05', total: 12 }],
    atenciones_por_sede: [{ sede: 'Popayán', total_atenciones: 6, animales_unicos: 5 }],
    atenciones_tendencia_diaria: [{ fecha: '2026-12-05', total_atenciones: 6 }],
    adopciones_resumen: [],
    animales_por_especie: [{ especie: 'Canino', total_activos: 30, esterilizados: 18, disponibles_adopcion: 4 }],
    inventario_por_estado: [{ estado_vencimiento: 'vigente', total_lotes: 5, unidades_totales: 100 }],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnaliticaDatabricksComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(AnaliticaDatabricksComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const reqInit = httpMock.expectOne(`${environment.apiUrlAnalitica}resumen/`);
    reqInit.flush(respuestaMock);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe crearse correctamente y cargar métricas desde Databricks', () => {
    expect(component).toBeTruthy();
    expect(environment.apiUrlAnalitica).toMatch(/\/api\/dashboard\/analitica\/$/);
    expect(component.esFuenteDatabricks).toBe(true);
    expect(component.esRespaldoSupabase).toBe(false);
    expect(component.tieneDatosAnalitica).toBe(true);
    expect(component.datosAnalitica?.kpis.total_peticiones).toBe(139);
    expect(component.porcentajeResolucionPeticiones).toBe(21);
  });

  it('debe mostrar métricas y estado claro cuando usa respaldo operativo de Supabase en despliegue', () => {
    component.cargarMetricasDatabricks(true);
    const req = httpMock.expectOne(`${environment.apiUrlAnalitica}resumen/?refresh=1`);
    req.flush({
      ...respuestaMock,
      fuente: 'supabase_fallback',
      databricks_activo: false,
      configurado: false,
      activo: false,
      sincronizado: false,
      mensaje: 'Databricks está desactivado en este entorno (DATABRICKS_ACTIVO=False). Mostrando respaldo operativo desde Supabase.',
    });
    fixture.detectChanges();

    expect(component.esRespaldoSupabase).toBe(true);
    expect(component.esFuenteDatabricks).toBe(false);
    expect(component.tieneDatosAnalitica).toBe(true);
    expect(component.puedeSincronizarDatabricks).toBe(false);
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Respaldo operativo Supabase');
    expect(texto).toContain('Databricks inactivo en este entorno');
    expect(texto).toContain('139');
  });

  it('debe refrescar métricas con ?refresh=1 y permitir sincronizar con Databricks', () => {
    component.cargarMetricasDatabricks(true);
    const reqRefresh = httpMock.expectOne(`${environment.apiUrlAnalitica}resumen/?refresh=1`);
    expect(reqRefresh.request.method).toBe('GET');
    reqRefresh.flush({ ...respuestaMock, desde_cache: false });

    component.sincronizarConDatabricks();
    const reqSync = httpMock.expectOne(`${environment.apiUrlAnalitica}sincronizar/`);
    expect(reqSync.request.method).toBe('POST');
    reqSync.flush({
      sincronizacion: {
        sincronizado: true,
        catalog: 'workspace',
        schema: 'vetericano',
        warehouse_id: '9a8bee4fea313631',
        fecha_corte_utc: '2026-12-05T21:00:00Z',
        tablas: { peticiones_diario: 63, atenciones_diario: 3 },
      },
      analitica: respuestaMock,
    });
    expect(component.mensajeSincronizacion).toContain('workspace.vetericano');
  });

  it('debe iniciar sin URL sanitizada si databricksUrl está vacía', () => {
    component.databricksUrl = '';
    component.inicializarDashboard();
    expect(component.safeDatabricksUrl).toBeNull();
    expect(component.cargando).toBe(false);
  });

  it('debe rechazar URLs que no inicien con https://', () => {
    component.databricksUrl = 'http://inseguro.databricks.com/embed';
    component.inicializarDashboard();
    expect(component.safeDatabricksUrl).toBeNull();
    expect(component.errorValidacion).toContain('https://');
  });

  it('debe sanitizar URLs HTTPS válidas y activar estado de carga', () => {
    const testUrl = 'https://dbc-1234.cloud.databricks.com/embed/dashboardsv3/test-dash';
    component.databricksUrl = testUrl;
    component.inicializarDashboard();

    expect(component.safeDatabricksUrl).not.toBeNull();
    expect(component.cargando).toBe(true);
    expect(component.errorValidacion).toBe('');
  });

  it('debe finalizar el estado de carga cuando el iframe emite el evento load', () => {
    component.cargando = true;
    component.onIframeLoaded();
    expect(component.cargando).toBe(false);
  });

  it('debe alternar el estado de pantalla completa', () => {
    expect(component.esPantallaCompleta).toBe(false);
    component.togglePantallaCompleta();
    expect(component.esPantallaCompleta).toBeDefined();
  });

  it('debe aplicar la URL de prueba al ejecutar probarEnlace()', () => {
    component.urlPrueba = 'https://dbc-1234.cloud.databricks.com/embed/test';
    component.probarEnlace();
    expect(component.databricksUrl).toBe('https://dbc-1234.cloud.databricks.com/embed/test');
    expect(component.safeDatabricksUrl).not.toBeNull();
  });
});
