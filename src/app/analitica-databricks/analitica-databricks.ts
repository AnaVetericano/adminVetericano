import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ElementRef,
  ViewChild,
  ChangeDetectorRef,
  HostListener
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Chart } from 'chart.js/auto';
import * as XLSX from 'xlsx';
import { PageTitleComponent } from '../page-title/page-title';
import {
  AnaliticaDatabricksService,
  FiltrosAnalitica,
  InventarioCoberturaItem,
  RespuestaAnaliticaDatabricks,
} from '../services/analitica-databricks.service';

@Component({
  selector: 'app-analitica-databricks',
  standalone: true,
  imports: [CommonModule, FormsModule, PageTitleComponent],
  templateUrl: './analitica-databricks.html',
  styleUrl: './analitica-databricks.css'
})
export class AnaliticaDatabricksComponent implements OnInit, OnDestroy {
  private sanitizer = inject(DomSanitizer);
  private cdr = inject(ChangeDetectorRef);
  private analiticaService = inject(AnaliticaDatabricksService, { optional: true });

  @ViewChild('contenedorDashboard') contenedorDashboard?: ElementRef<HTMLDivElement>;
  @ViewChild('iframeDatabricks') iframeDatabricks?: ElementRef<HTMLIFrameElement>;
  @ViewChild('chartTendenciaCanvas') chartTendenciaCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartConsultasCanvas') chartConsultasCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartEstadosCanvas') chartEstadosCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartTiposCanvas') chartTiposCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartEspeciesCanvas') chartEspeciesCanvas?: ElementRef<HTMLCanvasElement>;

  private chartTendencia?: Chart;
  private chartConsultas?: Chart;
  private chartEstados?: Chart;
  private chartTipos?: Chart;
  private chartEspecies?: Chart;

  /** Vista activa: 'metricas' (Analítica y Proyecciones) o 'ejecutivo' (Tablero Ejecutivo y Exportación) */
  modoVista: 'metricas' | 'ejecutivo' | 'embed' = 'metricas';
  mostrarEmbedAvanzado: boolean = false;

  /** Filtros interactivos reales conectados al backend/Databricks */
  diasSeleccionados: 7 | 30 | 90 = 30;
  horizonteSeleccionado: 15 | 30 = 15;
  tipoSeleccionado: string = '';
  especieSeleccionada: string = '';

  /** Catálogos acumulados para no perder opciones al filtrar por un valor */
  private tiposCatalogoCache = new Set<string>();
  private especiesCatalogoCache = new Set<string>();

  /** Filtros locales de la tabla de Farmacia CBA */
  filtroInventario: 'todos' | 'riesgo' | 'con_stock' | 'con_consumo' = 'todos';
  busquedaInsumo: string = '';
  mostrarTodosInsumos: boolean = false;

  /** Estado de métricas desde Databricks SQL Warehouse o respaldo Supabase */
  datosAnalitica: RespuestaAnaliticaDatabricks | null = null;
  cargandoMetricas: boolean = false;
  sincronizando: boolean = false;
  warehouseDespertando: boolean = false;
  mensajeWarehouse: string = '';
  errorMetricas: string = '';
  mensajeSincronizacion: string = '';

  /** Configuración opcional de URL de Databricks AI/BI Dashboard (iframe avanzado) */
  databricksUrl: string = '';
  safeDatabricksUrl: SafeResourceUrl | null = null;
  cargando: boolean = false;
  esPantallaCompleta: boolean = false;
  errorValidacion: string = '';
  urlPrueba: string = '';
  ultimaActualizacion: Date = new Date();

  ngOnInit(): void {
    this.inicializarDashboard();
    this.cargarMetricasDatabricks(false);
  }

  ngOnDestroy(): void {
    this.destruirGraficas();
  }

  get filtrosActuales(): FiltrosAnalitica {
    return {
      dias: this.diasSeleccionados,
      horizonte: this.horizonteSeleccionado,
      tipo: this.tipoSeleccionado || undefined,
      especie: this.especieSeleccionada || undefined,
    };
  }

  get hayFiltrosPersonalizados(): boolean {
    return (
      this.diasSeleccionados !== 30 ||
      this.horizonteSeleccionado !== 15 ||
      Boolean(this.tipoSeleccionado) ||
      Boolean(this.especieSeleccionada)
    );
  }

  get esFuenteDatabricks(): boolean {
    if (!this.datosAnalitica) return false;
    return this.datosAnalitica.fuente === 'databricks' || (!this.datosAnalitica.fuente && this.datosAnalitica.sincronizado);
  }

  get esRespaldoSupabase(): boolean {
    return this.datosAnalitica?.fuente === 'supabase_fallback';
  }

  get tieneDatosAnalitica(): boolean {
    if (!this.datosAnalitica) return false;
    return this.datosAnalitica.sincronizado || this.datosAnalitica.fuente === 'supabase_fallback';
  }

  get puedeSincronizarDatabricks(): boolean {
    if (!this.datosAnalitica) return false;
    const activo = this.datosAnalitica.databricks_activo ?? this.datosAnalitica.activo;
    return Boolean(activo && this.datosAnalitica.configurado);
  }

  get tiposPeticionDisponibles(): string[] {
    const conjunto = new Set<string>(this.tiposCatalogoCache);
    for (const t of this.datosAnalitica?.catalogos_filtro?.tipos_peticion || []) {
      if (t) conjunto.add(t);
    }
    for (const item of this.datosAnalitica?.peticiones_por_tipo || []) {
      if (item.tipo) conjunto.add(item.tipo);
    }
    for (const item of this.datosAnalitica?.proyecciones?.demanda_peticiones?.por_tipo || []) {
      if (item.tipo) conjunto.add(item.tipo);
    }
    if (this.tipoSeleccionado) {
      conjunto.add(this.tipoSeleccionado);
    }
    return Array.from(conjunto).sort((a, b) => a.localeCompare(b, 'es'));
  }

  get especiesDisponibles(): string[] {
    const conjunto = new Set<string>(this.especiesCatalogoCache);
    for (const e of this.datosAnalitica?.catalogos_filtro?.especies || []) {
      if (e) conjunto.add(e);
    }
    for (const item of this.datosAnalitica?.animales_por_especie || []) {
      if (item.especie) conjunto.add(item.especie);
    }
    for (const item of this.datosAnalitica?.proyecciones?.capacidad_clinica?.esterilizacion_por_especie || []) {
      if (item.especie) conjunto.add(item.especie);
    }
    for (const item of this.datosAnalitica?.proyecciones?.capacidad_clinica?.consultas_por_especie || []) {
      if (item.especie) conjunto.add(item.especie);
    }
    if (this.especieSeleccionada) {
      conjunto.add(this.especieSeleccionada);
    }
    return Array.from(conjunto).sort((a, b) => a.localeCompare(b, 'es'));
  }

  get filtroPeticionesActivo(): boolean {
    return this.diasSeleccionados !== 30 || Boolean(this.tipoSeleccionado);
  }

  get filtroClinicaActivo(): boolean {
    return this.diasSeleccionados !== 30 || Boolean(this.especieSeleccionada);
  }

  get peticionesMostradas(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    if (this.filtroPeticionesActivo) {
      if (typeof d.kpis.peticiones_ventana === 'number') {
        return d.kpis.peticiones_ventana;
      }
      return d.peticiones_por_estado.reduce((acc, e) => acc + (e.total || 0), 0);
    }
    return d.kpis.total_peticiones;
  }

  get peticionesVigentesMostradas(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    if (this.filtroPeticionesActivo && typeof d.kpis.peticiones_vigentes_ventana === 'number') {
      return d.kpis.peticiones_vigentes_ventana;
    }
    return d.kpis.peticiones_vigentes ?? d.kpis.total_peticiones;
  }

  get casosAtendidosMostrados(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    if (this.filtroPeticionesActivo && typeof d.kpis.casos_atendidos_ventana === 'number') {
      return d.kpis.casos_atendidos_ventana;
    }
    return d.kpis.casos_atendidos;
  }

  get peticionesPendientesMostradas(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    if (this.filtroPeticionesActivo && typeof d.kpis.peticiones_pendientes_ventana === 'number') {
      return d.kpis.peticiones_pendientes_ventana;
    }
    return d.kpis.peticiones_pendientes;
  }

  get porcentajeResolucionPeticiones(): number {
    const d = this.datosAnalitica;
    const kpis = d?.kpis;
    if (!kpis) return 0;
    if (this.filtroPeticionesActivo) {
      const tasaVentana = d?.proyecciones?.capacidad_clinica?.tasa_resolucion_vigente_pct;
      if (typeof tasaVentana === 'number') {
        return Math.round(tasaVentana);
      }
    }
    if (typeof kpis.tasa_resolucion_pct === 'number') {
      return Math.round(kpis.tasa_resolucion_pct);
    }
    const base = kpis.peticiones_vigentes ?? kpis.total_peticiones;
    if (base <= 0) return 0;
    return Math.round((kpis.casos_atendidos / base) * 100);
  }

  get consultasMostradas(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    if (this.filtroClinicaActivo && d.proyecciones?.capacidad_clinica) {
      return d.proyecciones.capacidad_clinica.consultas_periodo;
    }
    return d.kpis.total_consultas_clinicas ?? d.kpis.total_atenciones;
  }

  get animalesActivosMostrados(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    if (this.especieSeleccionada) {
      if (typeof d.kpis.animales_filtrados === 'number') {
        return d.kpis.animales_filtrados;
      }
      return d.animales_por_especie.reduce((acc, a) => acc + (a.total_activos || 0), 0);
    }
    return d.kpis.total_animales_activos;
  }

  get esterilizadosMostrados(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    if (this.especieSeleccionada) {
      if (typeof d.kpis.esterilizados_filtrados === 'number') {
        return d.kpis.esterilizados_filtrados;
      }
      return d.animales_por_especie.reduce((acc, a) => acc + (a.esterilizados || 0), 0);
    }
    return d.kpis.total_esterilizados ?? 0;
  }

  get stockTotalFarmacia(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    const inv = d.proyecciones?.inventario_cobertura || [];
    const sumaLista = inv.reduce((acc, item) => acc + (item.stock_total || 0), 0);
    return d.kpis.stock_total_unidades || sumaLista;
  }

  get stockBodegaFarmacia(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    const inv = d.proyecciones?.inventario_cobertura || [];
    const suma = inv.reduce((acc, item) => acc + (item.stock_bodega || 0), 0);
    return d.kpis.stock_bodega_unidades ?? suma;
  }

  get stockKitFarmacia(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    const inv = d.proyecciones?.inventario_cobertura || [];
    const suma = inv.reduce((acc, item) => acc + (item.stock_kit || 0), 0);
    return d.kpis.stock_kit_unidades ?? suma;
  }

  get totalInsumosMonitoreados(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    return d.kpis.total_insumos_monitoreados ?? (d.proyecciones?.inventario_cobertura?.length || 0);
  }

  get consumoTotalFarmacia(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    const inv = d.proyecciones?.inventario_cobertura || [];
    const suma = inv.reduce((acc, item) => acc + (item.consumo_periodo || 0), 0);
    return d.kpis.consumo_total_periodo ?? suma;
  }

  get rotacionKitFarmacia(): number {
    const d = this.datosAnalitica;
    if (!d) return 0;
    const inv = d.proyecciones?.inventario_cobertura || [];
    const suma = inv.reduce((acc, item) => acc + (item.rotacion_kit_periodo || 0), 0);
    return d.kpis.rotacion_kit_periodo ?? suma;
  }

  get insumosEnRiesgo(): InventarioCoberturaItem[] {
    const lista = this.datosAnalitica?.proyecciones?.inventario_cobertura || [];
    return lista.filter((item) =>
      ['AGOTADO', 'VENCIDO', 'CRITICO', 'ALERTA'].includes(item.riesgo_stock)
    );
  }

  get inventarioFiltradoBase(): InventarioCoberturaItem[] {
    const lista = this.datosAnalitica?.proyecciones?.inventario_cobertura || [];
    const term = this.busquedaInsumo.trim().toLowerCase();
    return lista.filter((item) => {
      if (this.filtroInventario === 'riesgo') {
        if (!['AGOTADO', 'VENCIDO', 'CRITICO', 'ALERTA'].includes(item.riesgo_stock)) return false;
      } else if (this.filtroInventario === 'con_stock') {
        if ((item.stock_total || 0) <= 0) return false;
      } else if (this.filtroInventario === 'con_consumo') {
        if ((item.consumo_periodo || 0) <= 0 && (item.rotacion_kit_periodo || 0) <= 0) return false;
      }
      if (term) {
        const nom = (item.nombre_medicamento || '').toLowerCase();
        const tip = (item.tipo || '').toLowerCase();
        if (!nom.includes(term) && !tip.includes(term)) return false;
      }
      return true;
    });
  }

  get inventarioVisible(): InventarioCoberturaItem[] {
    const base = this.inventarioFiltradoBase;
    if (this.mostrarTodosInsumos || this.busquedaInsumo.trim() || this.filtroInventario !== 'todos') {
      return base;
    }
    return base.slice(0, 12);
  }

  get conteoInventario(): { todos: number; riesgo: number; conStock: number; conConsumo: number } {
    const lista = this.datosAnalitica?.proyecciones?.inventario_cobertura || [];
    return {
      todos: lista.length,
      riesgo: lista.filter((i) => ['AGOTADO', 'VENCIDO', 'CRITICO', 'ALERTA'].includes(i.riesgo_stock)).length,
      conStock: lista.filter((i) => (i.stock_total || 0) > 0).length,
      conConsumo: lista.filter((i) => (i.consumo_periodo || 0) > 0 || (i.rotacion_kit_periodo || 0) > 0).length,
    };
  }

  get totalPublicacionesAdopcion(): number {
    return (this.datosAnalitica?.adopciones_resumen || []).reduce(
      (acc, r) => acc + (r.total_publicaciones || 0),
      0
    );
  }

  get totalSolicitudesAdopcion(): number {
    return (this.datosAnalitica?.adopciones_resumen || []).reduce(
      (acc, r) => acc + (r.total_solicitudes || 0),
      0
    );
  }

  get insightsEjecutivos(): string[] {
    const d = this.datosAnalitica;
    if (!d) return [];
    const notas: string[] = [];
    const proy = d.proyecciones;
    if (proy?.demanda_peticiones) {
      const dem = proy.demanda_peticiones;
      const signo = dem.pendiente_diaria > 0 ? '+' : '';
      notas.push(
        `Demanda proyectada (+${dem.horizonte_dias} días): ${dem.total_proyectado_periodo} peticiones estimadas ` +
        `(pendiente ${signo}${dem.pendiente_diaria} casos/día, promedio reciente ${dem.promedio_diario_reciente}/día).`
      );
      if (dem.por_tipo.length > 0) {
        const top = dem.por_tipo[0];
        notas.push(
          `Categoría principal: "${top.tipo}" acumula ${top.total_periodo} registros en los últimos ${this.diasSeleccionados} días ` +
          `y proyecta ${top.proyectado_periodo} casos para los próximos ${dem.horizonte_dias} días.`
        );
      }
    }
    if (proy?.capacidad_clinica) {
      const cap = proy.capacidad_clinica;
      notas.push(
        `Capacidad clínica: tasa de resolución ${this.porcentajeResolucionPeticiones}% ` +
        `(${this.casosAtendidosMostrados} de ${this.peticionesVigentesMostradas} vigentes), ` +
        `${cap.consultas_periodo} consultas clínicas en la ventana y cobertura de esterilización en ${cap.esterilizacion_global_pct}% ` +
        `(meta ${cap.meta_esterilizacion_pct}%).`
      );
    }
    if (this.stockTotalFarmacia > 0 || this.insumosEnRiesgo.length > 0) {
      const baseStock =
        `Farmacia CBA: ${this.stockTotalFarmacia.toLocaleString('es-CO')} unidades totales ` +
        `(${this.stockBodegaFarmacia.toLocaleString('es-CO')} bodega + ${this.stockKitFarmacia.toLocaleString('es-CO')} kits) ` +
        `en ${this.totalInsumosMonitoreados} insumos`;
      if (this.insumosEnRiesgo.length > 0) {
        const criticos = this.insumosEnRiesgo
          .slice(0, 3)
          .map((i) =>
            i.dias_cobertura_restantes !== null
              ? `${i.nombre_medicamento} (${i.dias_cobertura_restantes}d cobertura)`
              : `${i.nombre_medicamento} (${i.riesgo_stock})`
          )
          .join(', ');
        notas.push(`${baseStock}; ${this.insumosEnRiesgo.length} en alerta/agotados (${criticos}).`);
      } else {
        notas.push(`${baseStock}; stock operativo estable sin quiebres recientes.`);
      }
    }
    const terr = proy?.analisis_territorial || [];
    if (terr.length > 0) {
      const z = terr[0];
      notas.push(
        `Mayor concentración territorial: "${z.zona_barrio}" con ${z.total_peticiones} peticiones ` +
        `(${z.casos_criticos} críticas) y ${z.tasa_resolucion_pct}% de resolución.`
      );
    }
    return notas;
  }

  cambiarModo(modo: 'metricas' | 'ejecutivo' | 'embed'): void {
    this.modoVista = modo === 'embed' ? 'ejecutivo' : modo;
    if (modo === 'embed') {
      this.mostrarEmbedAvanzado = true;
    }
    this.cdr.markForCheck();
    if (this.modoVista === 'metricas' && this.tieneDatosAnalitica) {
      setTimeout(() => this.renderizarGraficas(), 50);
    }
  }

  aplicarVentanaDias(dias: 7 | 30 | 90): void {
    if (this.diasSeleccionados === dias) return;
    this.diasSeleccionados = dias;
    this.cargarMetricasDatabricks(false);
  }

  aplicarHorizonte(horizonte: 15 | 30): void {
    if (this.horizonteSeleccionado === horizonte) return;
    this.horizonteSeleccionado = horizonte;
    this.cargarMetricasDatabricks(false);
  }

  onFiltroCambiado(): void {
    this.cargarMetricasDatabricks(false);
  }

  limpiarFiltros(): void {
    this.diasSeleccionados = 30;
    this.horizonteSeleccionado = 15;
    this.tipoSeleccionado = '';
    this.especieSeleccionada = '';
    this.filtroInventario = 'todos';
    this.busquedaInsumo = '';
    this.mostrarTodosInsumos = false;
    this.cargarMetricasDatabricks(false);
  }

  private actualizarCatalogosDesdeRespuesta(res: RespuestaAnaliticaDatabricks): void {
    for (const t of res.catalogos_filtro?.tipos_peticion || []) {
      if (t) this.tiposCatalogoCache.add(t);
    }
    for (const item of res.peticiones_por_tipo || []) {
      if (item.tipo) this.tiposCatalogoCache.add(item.tipo);
    }
    for (const item of res.proyecciones?.demanda_peticiones?.por_tipo || []) {
      if (item.tipo) this.tiposCatalogoCache.add(item.tipo);
    }
    for (const e of res.catalogos_filtro?.especies || []) {
      if (e) this.especiesCatalogoCache.add(e);
    }
    for (const item of res.animales_por_especie || []) {
      if (item.especie) this.especiesCatalogoCache.add(item.especie);
    }
    for (const item of res.proyecciones?.capacidad_clinica?.esterilizacion_por_especie || []) {
      if (item.especie) this.especiesCatalogoCache.add(item.especie);
    }
    for (const item of res.proyecciones?.capacidad_clinica?.consultas_por_especie || []) {
      if (item.especie) this.especiesCatalogoCache.add(item.especie);
    }
  }

  cargarMetricasDatabricks(refresh: boolean = false): void {
    if (!this.analiticaService) return;

    this.cargandoMetricas = true;
    this.errorMetricas = '';
    this.warehouseDespertando = false;
    this.mensajeWarehouse = '';
    this.cdr.markForCheck();

    const usarFiltros = this.hayFiltrosPersonalizados ? this.filtrosActuales : undefined;
    this.analiticaService.obtenerResumen(refresh, usarFiltros).subscribe({
      next: (res) => {
        this.datosAnalitica = res;
        this.actualizarCatalogosDesdeRespuesta(res);
        this.cargandoMetricas = false;
        this.warehouseDespertando = Boolean(res.warehouse_iniciando);
        this.mensajeWarehouse = res.warehouse_iniciando ? res.mensaje : '';
        this.ultimaActualizacion = new Date();

        if (!this.databricksUrl && res.embed_url) {
          this.databricksUrl = res.embed_url;
          this.inicializarDashboard();
        }

        this.cdr.markForCheck();
        if (this.modoVista === 'metricas' && this.tieneDatosAnalitica) {
          setTimeout(() => this.renderizarGraficas(), 50);
        }
      },
      error: (err) => {
        this.cargandoMetricas = false;
        if (err?.status === 503 && err?.error?.warehouse_iniciando) {
          this.warehouseDespertando = true;
          this.mensajeWarehouse =
            err?.error?.detail ||
            'El SQL Warehouse de Databricks está despertando. Espera unos segundos y pulsa Actualizar.';
          this.cdr.markForCheck();
          return;
        }
        if (err?.status === 401) {
          this.errorMetricas = 'Sesión no autenticada o expirada (HTTP 401).';
        } else if (err?.status === 403) {
          this.errorMetricas = err?.error?.detail || 'Permisos insuficientes para consultar la analítica (HTTP 403).';
        } else {
          this.errorMetricas =
            err?.error?.detail ||
            'No fue posible consultar las métricas analíticas en el servidor.';
        }
        this.cdr.markForCheck();
      },
    });
  }

  sincronizarConDatabricks(): void {
    if (!this.analiticaService || this.sincronizando) return;
    if (this.datosAnalitica && !this.puedeSincronizarDatabricks) {
      this.errorMetricas =
        'Databricks no está activo o configurado en este entorno; la vista continúa operando con el respaldo de Supabase.';
      this.cdr.markForCheck();
      return;
    }

    this.sincronizando = true;
    this.errorMetricas = '';
    this.mensajeSincronizacion = '';
    this.warehouseDespertando = false;
    this.mensajeWarehouse = '';
    this.cdr.markForCheck();

    const usarFiltros = this.hayFiltrosPersonalizados ? this.filtrosActuales : undefined;
    this.analiticaService.sincronizar(usarFiltros).subscribe({
      next: (res) => {
        this.sincronizando = false;
        this.datosAnalitica = res.analitica;
        this.actualizarCatalogosDesdeRespuesta(res.analitica);
        this.ultimaActualizacion = new Date();
        const tablas = res.sincronizacion?.tablas || {};
        const dur = res.sincronizacion?.duracion_ms ? ` en ${(res.sincronizacion.duracion_ms / 1000).toFixed(1)} s` : '';
        this.mensajeSincronizacion =
          `Sincronizado${dur} en ${res.sincronizacion.catalog}.${res.sincronizacion.schema} ` +
          `(${tablas['peticiones_diario'] ?? 0} reg. peticiones, ${tablas['consultas_diario'] ?? 0} reg. consultas, ` +
          `${tablas['inventario_consumo_diario'] ?? 0} reg. kardex).`;
        this.cdr.markForCheck();
        if (this.modoVista === 'metricas' && this.tieneDatosAnalitica) {
          setTimeout(() => this.renderizarGraficas(), 50);
        }
      },
      error: (err) => {
        this.sincronizando = false;
        if (err?.status === 503 && err?.error?.warehouse_iniciando) {
          this.warehouseDespertando = true;
          this.mensajeWarehouse =
            err?.error?.detail ||
            'El SQL Warehouse de Databricks está despertando (inicio en frío). Intenta sincronizar nuevamente en ~20 segundos.';
          this.cdr.markForCheck();
          return;
        }
        this.errorMetricas =
          err?.error?.detail ||
          'No fue posible sincronizar los datos hacia Databricks.';
        this.cdr.markForCheck();
      },
    });
  }

  badgeRiesgoClass(riesgo: string): string {
    switch (riesgo) {
      case 'AGOTADO':
      case 'VENCIDO':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'CRITICO':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'ALERTA':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'ESTABLE':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  }

  formatearHoras(horas: number | null | undefined): string {
    if (horas === null || horas === undefined) return 'Sin datos';
    if (horas < 1) return `${Math.round(horas * 60)} min`;
    return `${horas.toFixed(1)} h`;
  }

  exportarExcel(): void {
    const d = this.datosAnalitica;
    if (!d) return;

    const wb = XLSX.utils.book_new();
    const resumenRows = [
      { Indicador: 'Origen de consulta', Valor: d.origen_consulta || d.fuente || '' },
      { Indicador: 'Última sincronización (UTC)', Valor: d.ultima_sincronizacion_utc || d.ultima_sincronizacion || '' },
      { Indicador: 'Ventana (días)', Valor: d.filtros_aplicados?.dias ?? this.diasSeleccionados },
      { Indicador: 'Horizonte proyección (días)', Valor: d.filtros_aplicados?.horizonte ?? this.horizonteSeleccionado },
      { Indicador: 'Total peticiones', Valor: d.kpis.total_peticiones },
      { Indicador: 'Peticiones vigentes', Valor: d.kpis.peticiones_vigentes ?? d.kpis.total_peticiones },
      { Indicador: 'Peticiones duplicadas', Valor: d.kpis.peticiones_duplicadas ?? 0 },
      { Indicador: 'Casos atendidos', Valor: d.kpis.casos_atendidos },
      { Indicador: 'Tasa resolución (%)', Valor: this.porcentajeResolucionPeticiones },
      { Indicador: 'Consultas clínicas totales', Valor: d.kpis.total_consultas_clinicas ?? d.kpis.total_atenciones },
      { Indicador: 'Animales activos', Valor: d.kpis.total_animales_activos },
      { Indicador: 'Stock total farmacia (uds)', Valor: d.kpis.stock_total_unidades ?? 0 },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenRows), 'Resumen');

    if (d.proyecciones?.demanda_peticiones?.serie?.length) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(d.proyecciones.demanda_peticiones.serie),
        'Proyeccion_Demanda'
      );
    }
    if (d.proyecciones?.demanda_peticiones?.por_tipo?.length) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(d.proyecciones.demanda_peticiones.por_tipo),
        'Demanda_Por_Tipo'
      );
    }
    if (d.proyecciones?.inventario_cobertura?.length) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(d.proyecciones.inventario_cobertura),
        'Cobertura_Farmacia'
      );
    }
    if (d.proyecciones?.analisis_territorial?.length) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(d.proyecciones.analisis_territorial),
        'Analisis_Territorial'
      );
    }
    if (d.proyecciones?.capacidad_clinica?.esterilizacion_por_especie?.length) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(d.proyecciones.capacidad_clinica.esterilizacion_por_especie),
        'Esterilizaciones'
      );
    }

    const fechaArchivo = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Vetericano_Analitica_Databricks_${fechaArchivo}.xlsx`);
  }

  exportarCsv(): void {
    const d = this.datosAnalitica;
    if (!d) return;
    const filas = d.proyecciones?.demanda_peticiones?.serie || [];
    const encabezados = ['fecha', 'real', 'media_movil_7d', 'proyectado', 'banda_inferior', 'banda_superior', 'es_proyeccion'];
    const lineas = [
      encabezados.join(','),
      ...filas.map((r) =>
        [
          r.fecha,
          r.real ?? '',
          r.media_movil_7d ?? '',
          r.proyectado ?? '',
          r.banda_inferior ?? '',
          r.banda_superior ?? '',
          r.es_proyeccion ? 'true' : 'false',
        ].join(',')
      ),
    ];
    const blob = new Blob([lineas.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `Vetericano_Proyeccion_Demanda_${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  imprimirReporte(): void {
    window.print();
  }

  private destruirGraficas(): void {
    this.chartTendencia?.destroy();
    this.chartConsultas?.destroy();
    this.chartEstados?.destroy();
    this.chartTipos?.destroy();
    this.chartEspecies?.destroy();
    this.chartTendencia = undefined;
    this.chartConsultas = undefined;
    this.chartEstados = undefined;
    this.chartTipos = undefined;
    this.chartEspecies = undefined;
  }

  private renderizarGraficas(): void {
    this.destruirGraficas();
    const datos = this.datosAnalitica;
    if (!datos || !this.tieneDatosAnalitica) return;

    const paleta = ['#4141A5', '#170B3D', '#F1C63C', '#067647', '#0284C7', '#D97706', '#DC2626', '#64748B'];

    // 1. Gráfica principal: Histórico real + Media móvil 7d + Proyección punteada Databricks SQL
    const ctxTend = this.chartTendenciaCanvas?.nativeElement?.getContext('2d');
    const serieProy = datos.proyecciones?.demanda_peticiones?.serie || [];
    if (ctxTend && serieProy.length > 0) {
      const ultimoIdxReal = serieProy.reduce((acc, item, i) => (!item.es_proyeccion ? i : acc), -1);
      const datosReales = serieProy.map((item) => item.real);
      const datosMm7 = serieProy.map((item) => item.media_movil_7d);
      const datosProy = serieProy.map((item, idx) => {
        if (idx === ultimoIdxReal && item.real !== null) return item.real;
        return item.proyectado;
      });
      const bandaSup = serieProy.map((item) => item.banda_superior);
      const bandaInf = serieProy.map((item) => item.banda_inferior);

      this.chartTendencia = new Chart(ctxTend, {
        type: 'line',
        data: {
          labels: serieProy.map((d) => d.fecha.slice(5)),
          datasets: [
            {
              label: 'Peticiones reales',
              data: datosReales,
              borderColor: '#4141A5',
              backgroundColor: 'rgba(65, 65, 165, 0.12)',
              fill: true,
              tension: 0.28,
              pointRadius: 2.5,
              borderWidth: 2.5,
            },
            {
              label: 'Media móvil 7d',
              data: datosMm7,
              borderColor: '#F1C63C',
              backgroundColor: 'transparent',
              tension: 0.35,
              pointRadius: 0,
              borderWidth: 2,
            },
            {
              label: `Proyección SQL (+${datos.proyecciones?.demanda_peticiones?.horizonte_dias ?? this.horizonteSeleccionado}d)`,
              data: datosProy,
              borderColor: '#170B3D',
              backgroundColor: 'rgba(23, 11, 61, 0.06)',
              borderDash: [6, 5],
              tension: 0.15,
              pointRadius: 2,
              borderWidth: 2.5,
            },
            {
              label: 'Banda superior',
              data: bandaSup,
              borderColor: 'rgba(23, 11, 61, 0.22)',
              borderDash: [2, 3],
              pointRadius: 0,
              borderWidth: 1,
              fill: false,
            },
            {
              label: 'Banda inferior',
              data: bandaInf,
              borderColor: 'rgba(23, 11, 61, 0.22)',
              borderDash: [2, 3],
              pointRadius: 0,
              borderWidth: 1,
              fill: '-1',
              backgroundColor: 'rgba(65, 65, 165, 0.05)',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              position: 'bottom',
              labels: { boxWidth: 12, font: { size: 11 } },
            },
          },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    } else if (ctxTend && datos.peticiones_tendencia_diaria.length > 0) {
      this.chartTendencia = new Chart(ctxTend, {
        type: 'line',
        data: {
          labels: datos.peticiones_tendencia_diaria.map((d) => d.fecha),
          datasets: [
            {
              label: 'Peticiones por día',
              data: datos.peticiones_tendencia_diaria.map((d) => d.total ?? 0),
              borderColor: '#4141A5',
              backgroundColor: 'rgba(65, 65, 165, 0.12)',
              fill: true,
              tension: 0.3,
              pointRadius: 3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }

    // 2. Gráfica de consultas clínicas por fecha
    const ctxCons = this.chartConsultasCanvas?.nativeElement?.getContext('2d');
    const tendCons = datos.proyecciones?.capacidad_clinica?.tendencia_consultas || [];
    if (ctxCons && tendCons.length > 0) {
      this.chartConsultas = new Chart(ctxCons, {
        type: 'bar',
        data: {
          labels: tendCons.map((c) => c.fecha.slice(5)),
          datasets: [
            {
              label: 'Consultas clínicas',
              data: tendCons.map((c) => c.total_consultas),
              backgroundColor: '#4141A5',
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }

    // 3. Distribución por estado
    const ctxEst = this.chartEstadosCanvas?.nativeElement?.getContext('2d');
    if (ctxEst && datos.peticiones_por_estado.length > 0) {
      this.chartEstados = new Chart(ctxEst, {
        type: 'doughnut',
        data: {
          labels: datos.peticiones_por_estado.map((e) => e.estado),
          datasets: [
            {
              data: datos.peticiones_por_estado.map((e) => e.total),
              backgroundColor: datos.peticiones_por_estado.map((_, i) => paleta[i % paleta.length]),
              borderWidth: 2,
              borderColor: '#ffffff',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
          },
        },
      });
    }

    // 4. Peticiones por tipo
    const ctxTipos = this.chartTiposCanvas?.nativeElement?.getContext('2d');
    if (ctxTipos && datos.peticiones_por_tipo.length > 0) {
      this.chartTipos = new Chart(ctxTipos, {
        type: 'bar',
        data: {
          labels: datos.peticiones_por_tipo.map((t) => t.tipo),
          datasets: [
            {
              label: 'Peticiones',
              data: datos.peticiones_por_tipo.map((t) => t.total),
              backgroundColor: '#170B3D',
              borderRadius: 6,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: { x: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }

    // 5. Animales activos vs esterilizados por especie
    const ctxEsp = this.chartEspeciesCanvas?.nativeElement?.getContext('2d');
    if (ctxEsp && datos.animales_por_especie.length > 0) {
      this.chartEspecies = new Chart(ctxEsp, {
        type: 'bar',
        data: {
          labels: datos.animales_por_especie.map((e) => e.especie),
          datasets: [
            {
              label: 'Activos',
              data: datos.animales_por_especie.map((e) => e.total_activos),
              backgroundColor: '#4141A5',
              borderRadius: 6,
            },
            {
              label: 'Esterilizados',
              data: datos.animales_por_especie.map((e) => e.esterilizados),
              backgroundColor: '#F1C63C',
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
        },
      });
    }
  }

  inicializarDashboard(): void {
    this.errorValidacion = '';
    const urlLimpia = this.databricksUrl.trim();

    if (!urlLimpia) {
      this.safeDatabricksUrl = null;
      this.cargando = false;
      this.cdr.markForCheck();
      return;
    }

    if (!urlLimpia.toLowerCase().startsWith('https://')) {
      this.errorValidacion = 'Por motivos de seguridad, la URL de Databricks debe comenzar con https://';
      this.safeDatabricksUrl = null;
      this.cargando = false;
      this.cdr.markForCheck();
      return;
    }

    this.cargando = true;
    this.safeDatabricksUrl = this.sanitizer.bypassSecurityTrustResourceUrl(urlLimpia);
    this.ultimaActualizacion = new Date();
    this.cdr.markForCheck();
  }

  onIframeLoaded(): void {
    this.cargando = false;
    this.cdr.markForCheck();
  }

  actualizarVista(): void {
    if (this.modoVista === 'metricas') {
      this.cargarMetricasDatabricks(true);
      return;
    }

    if (!this.safeDatabricksUrl) {
      this.cargarMetricasDatabricks(true);
      return;
    }

    this.cargando = true;
    this.ultimaActualizacion = new Date();

    if (this.iframeDatabricks && this.iframeDatabricks.nativeElement) {
      const iframe = this.iframeDatabricks.nativeElement;
      const srcOriginal = iframe.src;
      iframe.src = '';
      setTimeout(() => {
        iframe.src = srcOriginal;
      }, 60);
    } else {
      this.inicializarDashboard();
    }
  }

  togglePantallaCompleta(): void {
    const contenedor = this.contenedorDashboard?.nativeElement;

    if (!document.fullscreenElement && contenedor) {
      if (contenedor.requestFullscreen) {
        contenedor.requestFullscreen().catch(() => {
          this.esPantallaCompleta = !this.esPantallaCompleta;
        });
      } else {
        this.esPantallaCompleta = !this.esPantallaCompleta;
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {
          this.esPantallaCompleta = false;
        });
      } else {
        this.esPantallaCompleta = false;
      }
    }
  }

  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    this.esPantallaCompleta = !!document.fullscreenElement;
    this.cdr.markForCheck();
  }

  probarEnlace(): void {
    const enlace = this.urlPrueba.trim();
    if (enlace) {
      this.databricksUrl = enlace;
      this.inicializarDashboard();
    }
  }
}
