import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface FiltrosAnalitica {
  dias?: 7 | 30 | 90;
  horizonte?: 15 | 30;
  tipo?: string;
  especie?: string;
}

export interface AnaliticaKpis {
  total_peticiones: number;
  peticiones_duplicadas?: number;
  peticiones_vigentes?: number;
  casos_atendidos: number;
  peticiones_pendientes: number;
  alertas_duplicados_pendientes?: number;
  tasa_resolucion_pct?: number;
  peticiones_ventana?: number;
  peticiones_vigentes_ventana?: number;
  casos_atendidos_ventana?: number;
  peticiones_pendientes_ventana?: number;
  total_atenciones: number;
  total_consultas_clinicas?: number;
  total_animales_activos: number;
  total_esterilizados?: number;
  animales_filtrados?: number;
  esterilizados_filtrados?: number;
  disponibles_adopcion_filtrados?: number;
  publicaciones_adopcion_activas: number;
  solicitudes_adopcion_pendientes: number;
  sedes_activas: number;
  lotes_vencidos: number;
  lotes_proximos_vencer: number;
  stock_total_unidades?: number;
  stock_bodega_unidades?: number;
  stock_kit_unidades?: number;
  total_insumos_monitoreados?: number;
  insumos_agotados?: number;
  insumos_en_alerta?: number;
  consumo_total_periodo?: number;
  rotacion_kit_periodo?: number;
}

export interface AnaliticaEstadoItem {
  estado: string;
  total: number;
}

export interface AnaliticaTipoItem {
  tipo: string;
  total: number;
}

export interface AnaliticaTendenciaItem {
  fecha: string;
  total?: number;
  total_atenciones?: number;
}

export interface AnaliticaSedeItem {
  sede: string;
  total_atenciones: number;
  animales_unicos: number;
}

export interface AnaliticaAdopcionItem {
  estado: string;
  total_publicaciones: number;
  total_solicitudes: number;
}

export interface AnaliticaEspecieItem {
  especie: string;
  total_activos: number;
  esterilizados: number;
  disponibles_adopcion: number;
}

export interface AnaliticaInventarioItem {
  estado_vencimiento: string;
  total_lotes: number;
  unidades_totales: number;
}

export interface DemandaSerieItem {
  fecha: string;
  real: number | null;
  media_movil_7d: number | null;
  proyectado: number | null;
  banda_superior: number | null;
  banda_inferior: number | null;
  es_proyeccion: boolean;
}

export interface DemandaPorTipoItem {
  tipo: string;
  total_periodo: number;
  promedio_diario: number;
  tendencia_diaria: number;
  variacion_semanal_pct: number;
  proyectado_periodo: number;
}

export interface EsterilizacionEspecieItem {
  especie: string;
  total_activos: number;
  esterilizados: number;
  porcentaje_actual: number;
  faltantes_para_meta: number;
  disponibles_adopcion: number;
}

export interface ConsultaTendenciaItem {
  fecha: string;
  total_consultas: number;
}

export interface ConsultaEspecieItem {
  especie: string;
  total_consultas: number;
  ingresos_cba: number;
  animales_unicos: number;
}

export interface InventarioMovimientosResumen {
  consumo_clinica: number;
  retiro_gestor: number;
  asignado_kit: number;
  comprado: number;
}

export interface CapacidadClinicaProyeccion {
  tasa_resolucion_vigente_pct: number;
  horas_promedio_asignacion: number | null;
  horas_mediana_asignacion: number | null;
  horas_promedio_visita: number | null;
  horas_mediana_visita: number | null;
  consultas_periodo: number;
  promedio_consultas_semanal: number;
  esterilizacion_global_pct: number;
  meta_esterilizacion_pct: number;
  esterilizacion_por_especie: EsterilizacionEspecieItem[];
  tendencia_consultas: ConsultaTendenciaItem[];
  consultas_por_especie?: ConsultaEspecieItem[];
}

export interface InventarioCoberturaItem {
  id_medicamento: number;
  nombre_medicamento: string;
  tipo: string;
  stock_bodega: number;
  stock_kit: number;
  stock_total: number;
  consumo_periodo: number;
  rotacion_kit_periodo: number;
  consumo_diario_promedio: number;
  dias_cobertura_restantes: number | null;
  dias_min_vencimiento: number | null;
  riesgo_stock: 'AGOTADO' | 'VENCIDO' | 'CRITICO' | 'ALERTA' | 'ESTABLE' | 'SIN_CONSUMO_RECIENTE' | string;
}

export interface AnalisisTerritorialItem {
  zona_barrio: string;
  sede: string;
  total_peticiones: number;
  casos_criticos: number;
  casos_atendidos: number;
  tasa_resolucion_pct: number;
  horas_respuesta_promedio: number | null;
}

export interface ProyeccionesAnalitica {
  demanda_peticiones: {
    horizonte_dias: number;
    pendiente_diaria: number;
    promedio_diario_reciente: number;
    variacion_semanal_pct: number;
    total_proyectado_periodo: number;
    serie: DemandaSerieItem[];
    por_tipo: DemandaPorTipoItem[];
  };
  capacidad_clinica: CapacidadClinicaProyeccion;
  inventario_cobertura: InventarioCoberturaItem[];
  inventario_movimientos?: InventarioMovimientosResumen;
  analisis_territorial: AnalisisTerritorialItem[];
}

export interface RespuestaAnaliticaDatabricks {
  fuente?: 'databricks' | 'supabase_fallback';
  origen_consulta?: string;
  databricks_activo?: boolean;
  configurado: boolean;
  activo: boolean;
  sincronizado: boolean;
  desde_cache: boolean;
  warehouse_iniciando?: boolean;
  latencia_ms?: number;
  mensaje: string;
  warehouse_id: string;
  catalog: string;
  schema: string;
  embed_url: string;
  ultima_sincronizacion: string | null;
  ultima_sincronizacion_utc?: string | null;
  filtros_aplicados?: {
    dias: number;
    horizonte: number;
    tipo: string;
    especie: string;
  };
  catalogos_filtro?: {
    tipos_peticion: string[];
    especies: string[];
  };
  kpis: AnaliticaKpis;
  peticiones_por_estado: AnaliticaEstadoItem[];
  peticiones_por_tipo: AnaliticaTipoItem[];
  peticiones_tendencia_diaria: AnaliticaTendenciaItem[];
  atenciones_por_sede: AnaliticaSedeItem[];
  atenciones_tendencia_diaria: AnaliticaTendenciaItem[];
  adopciones_resumen: AnaliticaAdopcionItem[];
  animales_por_especie: AnaliticaEspecieItem[];
  inventario_por_estado: AnaliticaInventarioItem[];
  proyecciones?: ProyeccionesAnalitica;
}

export interface RespuestaSincronizacionDatabricks {
  sincronizacion: {
    sincronizado: boolean;
    catalog: string;
    schema: string;
    warehouse_id: string;
    fecha_corte_utc: string;
    duracion_ms?: number;
    tablas: Record<string, number>;
  };
  analitica: RespuestaAnaliticaDatabricks;
}

@Injectable({
  providedIn: 'root',
})
export class AnaliticaDatabricksService {
  private http = inject(HttpClient);
  private readonly baseUrl =
    (environment.apiUrlAnalitica || `${environment.apiBaseUrl}/dashboard/analitica/`).replace(/\/+$/, '') + '/';

  private construirParams(refresh: boolean, filtros?: FiltrosAnalitica): HttpParams {
    let params = new HttpParams();
    if (refresh) {
      params = params.set('refresh', '1');
    }
    if (filtros?.dias) {
      params = params.set('dias', String(filtros.dias));
    }
    if (filtros?.horizonte) {
      params = params.set('horizonte', String(filtros.horizonte));
    }
    if (filtros?.tipo) {
      params = params.set('tipo', filtros.tipo);
    }
    if (filtros?.especie) {
      params = params.set('especie', filtros.especie);
    }
    return params;
  }

  obtenerResumen(refresh: boolean = false, filtros?: FiltrosAnalitica): Observable<RespuestaAnaliticaDatabricks> {
    const params = this.construirParams(refresh, filtros);
    return this.http.get<RespuestaAnaliticaDatabricks>(`${this.baseUrl}resumen/`, { params });
  }

  sincronizar(filtros?: FiltrosAnalitica): Observable<RespuestaSincronizacionDatabricks> {
    const params = this.construirParams(false, filtros);
    return this.http.post<RespuestaSincronizacionDatabricks>(`${this.baseUrl}sincronizar/`, {}, { params });
  }
}
