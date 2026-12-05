import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface AnaliticaKpis {
  total_peticiones: number;
  casos_atendidos: number;
  peticiones_pendientes: number;
  total_atenciones: number;
  total_animales_activos: number;
  publicaciones_adopcion_activas: number;
  solicitudes_adopcion_pendientes: number;
  sedes_activas: number;
  lotes_vencidos: number;
  lotes_proximos_vencer: number;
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

export interface RespuestaAnaliticaDatabricks {
  fuente?: 'databricks' | 'supabase_fallback';
  databricks_activo?: boolean;
  configurado: boolean;
  activo: boolean;
  sincronizado: boolean;
  desde_cache: boolean;
  mensaje: string;
  warehouse_id: string;
  catalog: string;
  schema: string;
  embed_url: string;
  ultima_sincronizacion: string | null;
  kpis: AnaliticaKpis;
  peticiones_por_estado: AnaliticaEstadoItem[];
  peticiones_por_tipo: AnaliticaTipoItem[];
  peticiones_tendencia_diaria: AnaliticaTendenciaItem[];
  atenciones_por_sede: AnaliticaSedeItem[];
  atenciones_tendencia_diaria: AnaliticaTendenciaItem[];
  adopciones_resumen: AnaliticaAdopcionItem[];
  animales_por_especie: AnaliticaEspecieItem[];
  inventario_por_estado: AnaliticaInventarioItem[];
}

export interface RespuestaSincronizacionDatabricks {
  sincronizacion: {
    sincronizado: boolean;
    catalog: string;
    schema: string;
    warehouse_id: string;
    fecha_corte_utc: string;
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

  obtenerResumen(refresh: boolean = false): Observable<RespuestaAnaliticaDatabricks> {
    let params = new HttpParams();
    if (refresh) {
      params = params.set('refresh', '1');
    }
    return this.http.get<RespuestaAnaliticaDatabricks>(`${this.baseUrl}resumen/`, { params });
  }

  sincronizar(): Observable<RespuestaSincronizacionDatabricks> {
    return this.http.post<RespuestaSincronizacionDatabricks>(`${this.baseUrl}sincronizar/`, {});
  }
}
