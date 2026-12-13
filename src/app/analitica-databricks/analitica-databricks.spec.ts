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
    origen_consulta: 'Databricks SQL Warehouse (workspace.vetericano · 9a8bee4fea313631)',
    databricks_activo: true,
    configurado: true,
    activo: true,
    sincronizado: true,
    desde_cache: false,
    latencia_ms: 420,
    mensaje: 'Métricas y proyecciones SQL calculadas en Databricks (workspace.vetericano).',
    warehouse_id: '9a8bee4fea313631',
    catalog: 'workspace',
    schema: 'vetericano',
    embed_url: '',
    ultima_sincronizacion: '2026-12-05T21:00:00.000Z',
    ultima_sincronizacion_utc: '2026-12-05T21:00:00.000Z',
    filtros_aplicados: { dias: 30, horizonte: 15, tipo: '', especie: '' },
    catalogos_filtro: {
      tipos_peticion: ['Animal Herido', 'Maltrato animal'],
      especies: ['Canino', 'Felinos'],
    },
    kpis: {
      total_peticiones: 139,
      peticiones_duplicadas: 2,
      peticiones_vigentes: 137,
      casos_atendidos: 29,
      peticiones_pendientes: 108,
      alertas_duplicados_pendientes: 439,
      tasa_resolucion_pct: 21.2,
      total_atenciones: 8,
      total_consultas_clinicas: 47,
      total_animales_activos: 42,
      total_esterilizados: 6,
      publicaciones_adopcion_activas: 0,
      solicitudes_adopcion_pendientes: 0,
      sedes_activas: 0,
      lotes_vencidos: 0,
      lotes_proximos_vencer: 0,
      stock_total_unidades: 5011,
    },
    peticiones_por_estado: [{ estado: 'En revisión', total: 84 }],
    peticiones_por_tipo: [{ tipo: 'Animal Herido', total: 56 }],
    peticiones_tendencia_diaria: [{ fecha: '2026-12-05', total: 12 }],
    atenciones_por_sede: [{ sede: 'CBA Popayán (Sede Única)', total_atenciones: 8, animales_unicos: 6 }],
    atenciones_tendencia_diaria: [{ fecha: '2026-12-05', total_atenciones: 3 }],
    adopciones_resumen: [],
    animales_por_especie: [{ especie: 'Canino', total_activos: 34, esterilizados: 5, disponibles_adopcion: 5 }],
    inventario_por_estado: [{ estado_vencimiento: 'sin_fecha', total_lotes: 23, unidades_totales: 4477 }],
    proyecciones: {
      demanda_peticiones: {
        horizonte_dias: 15,
        pendiente_diaria: 0.12,
        promedio_diario_reciente: 4.71,
        variacion_semanal_pct: -2.9,
        total_proyectado_periodo: 96,
        serie: [
          {
            fecha: '2026-12-04',
            real: 5,
            media_movil_7d: 4.5,
            proyectado: null,
            banda_superior: null,
            banda_inferior: null,
            es_proyeccion: false,
          },
          {
            fecha: '2026-12-05',
            real: null,
            media_movil_7d: null,
            proyectado: 5.1,
            banda_superior: 7.5,
            banda_inferior: 2.7,
            es_proyeccion: true,
          },
        ],
        por_tipo: [
          {
            tipo: 'Animal Herido',
            total_periodo: 47,
            promedio_diario: 1.68,
            tendencia_diaria: 0.03,
            variacion_semanal_pct: -40.0,
            proyectado_periodo: 34,
          },
        ],
      },
      capacidad_clinica: {
        tasa_resolucion_vigente_pct: 21.2,
        horas_promedio_asignacion: 43.31,
        horas_mediana_asignacion: 6.57,
        horas_promedio_visita: 38.64,
        horas_mediana_visita: 1.4,
        consultas_periodo: 45,
        promedio_consultas_semanal: 10.5,
        esterilizacion_global_pct: 14.3,
        meta_esterilizacion_pct: 80.0,
        esterilizacion_por_especie: [
          {
            especie: 'Canino',
            total_activos: 34,
            esterilizados: 5,
            porcentaje_actual: 14.7,
            faltantes_para_meta: 23,
            disponibles_adopcion: 5,
          },
        ],
        tendencia_consultas: [{ fecha: '2026-12-05', total_consultas: 2 }],
      },
      inventario_cobertura: [
        {
          id_medicamento: 12,
          nombre_medicamento: 'AGUA OXIGENADA OSA',
          tipo: 'Otros',
          stock_bodega: 88,
          stock_kit: 9,
          stock_total: 97,
          consumo_periodo: 163,
          rotacion_kit_periodo: 0,
          consumo_diario_promedio: 5.43,
          dias_cobertura_restantes: 17.9,
          dias_min_vencimiento: null,
          riesgo_stock: 'ALERTA',
        },
      ],
      analisis_territorial: [
        {
          zona_barrio: 'Sector Norte (Popayán)',
          sede: 'CBA Popayán (Sede Única)',
          total_peticiones: 49,
          casos_criticos: 33,
          casos_atendidos: 1,
          tasa_resolucion_pct: 2.0,
          horas_respuesta_promedio: null,
        },
      ],
    },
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

  it('debe crearse correctamente y cargar métricas y proyecciones desde Databricks', () => {
    expect(component).toBeTruthy();
    expect(environment.apiUrlAnalitica).toMatch(/\/api\/dashboard\/analitica\/$/);
    expect(component.esFuenteDatabricks).toBe(true);
    expect(component.esRespaldoSupabase).toBe(false);
    expect(component.tieneDatosAnalitica).toBe(true);
    expect(component.datosAnalitica?.kpis.total_peticiones).toBe(139);
    expect(component.porcentajeResolucionPeticiones).toBe(21);
    expect(component.insumosEnRiesgo.length).toBe(1);
    expect(component.insightsEjecutivos.length).toBeGreaterThan(2);
  });

  it('debe aplicar filtros interactivos reales de ventana, horizonte y tipo hacia el backend', () => {
    component.aplicarVentanaDias(7);
    const req7 = httpMock.expectOne(`${environment.apiUrlAnalitica}resumen/?dias=7&horizonte=15`);
    req7.flush({ ...respuestaMock, filtros_aplicados: { dias: 7, horizonte: 15, tipo: '', especie: '' } });

    component.tipoSeleccionado = 'Animal Herido';
    component.aplicarHorizonte(30);
    const req30 = httpMock.expectOne(
      `${environment.apiUrlAnalitica}resumen/?dias=7&horizonte=30&tipo=Animal%20Herido`
    );
    req30.flush({
      ...respuestaMock,
      filtros_aplicados: { dias: 7, horizonte: 30, tipo: 'Animal Herido', especie: '' },
    });
    expect(component.hayFiltrosPersonalizados).toBe(true);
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
        duracion_ms: 4200,
        tablas: { peticiones_diario: 63, consultas_diario: 21, inventario_consumo_diario: 46 },
      },
      analitica: respuestaMock,
    });
    expect(component.mensajeSincronizacion).toContain('workspace.vetericano');
  });

  it('debe mostrar el Tablero Ejecutivo y Exportación con el visor embebido colapsable', () => {
    component.cambiarModo('ejecutivo');
    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Resumen Ejecutivo CBA');
    expect(texto).toContain('Descargar Excel Multi-Hoja');
    expect(component.mostrarEmbedAvanzado).toBe(false);
  });

  it('debe validar URLs HTTPS para el visor embebido avanzado', () => {
    component.databricksUrl = 'http://inseguro.databricks.com/embed';
    component.inicializarDashboard();
    expect(component.safeDatabricksUrl).toBeNull();
    expect(component.errorValidacion).toContain('https://');

    const testUrl = 'https://dbc-1234.cloud.databricks.com/embed/dashboardsv3/test-dash';
    component.urlPrueba = testUrl;
    component.probarEnlace();
    expect(component.safeDatabricksUrl).not.toBeNull();
    expect(component.cargando).toBe(true);
    component.onIframeLoaded();
    expect(component.cargando).toBe(false);
  });

  it('debe poblar dinámicamente tipos y especies y mostrar el stock total real de Farmacia CBA', () => {
    expect(component.tiposPeticionDisponibles).toEqual(['Animal Herido', 'Maltrato animal']);
    expect(component.especiesDisponibles).toEqual(['Canino', 'Felinos']);
    expect(component.stockTotalFarmacia).toBe(5011);

    fixture.detectChanges();
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('5,011');

    // Incluso si una respuesta filtrada omite catalogos_filtro, conserva las opciones conocidas
    component.tipoSeleccionado = 'Animal Herido';
    component.onFiltroCambiado();
    const req = httpMock.expectOne(
      `${environment.apiUrlAnalitica}resumen/?dias=30&horizonte=15&tipo=Animal%20Herido`
    );
    req.flush({
      ...respuestaMock,
      catalogos_filtro: undefined,
      peticiones_por_tipo: [{ tipo: 'Animal Herido', total: 56 }],
    });
    expect(component.tiposPeticionDisponibles).toEqual(['Animal Herido', 'Maltrato animal']);
    expect(component.especiesDisponibles).toEqual(['Canino', 'Felinos']);
  });

  it('debe mostrar aviso amigable cuando el SQL Warehouse está despertando durante sincronización', () => {
    component.sincronizarConDatabricks();
    const reqSync = httpMock.expectOne(`${environment.apiUrlAnalitica}sincronizar/`);
    reqSync.flush(
      {
        detail: 'El SQL Warehouse de Databricks está despertando (HTTP 503). Intenta en ~20s.',
        sincronizado: false,
        warehouse_iniciando: true,
        reintentar_en_segundos: 20,
      },
      { status: 503, statusText: 'Service Unavailable' }
    );
    fixture.detectChanges();

    expect(component.warehouseDespertando).toBe(true);
    expect(component.errorMetricas).toBe('');
    expect(component.mensajeWarehouse).toContain('despertando');
  });
});
