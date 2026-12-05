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
import { PageTitleComponent } from '../page-title/page-title';
import {
  AnaliticaDatabricksService,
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
  @ViewChild('chartEstadosCanvas') chartEstadosCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartTiposCanvas') chartTiposCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('chartEspeciesCanvas') chartEspeciesCanvas?: ElementRef<HTMLCanvasElement>;

  private chartTendencia?: Chart;
  private chartEstados?: Chart;
  private chartTipos?: Chart;
  private chartEspecies?: Chart;

  /** Vista activa: 'metricas' (SQL Warehouse / respaldo Supabase) o 'embed' (Iframe AI/BI opcional) */
  modoVista: 'metricas' | 'embed' = 'metricas';

  /** Estado de métricas desde Databricks SQL Warehouse o respaldo Supabase */
  datosAnalitica: RespuestaAnaliticaDatabricks | null = null;
  cargandoMetricas: boolean = false;
  sincronizando: boolean = false;
  errorMetricas: string = '';
  mensajeSincronizacion: string = '';

  /**
   * ============================================================================
   * CONFIGURACIÓN OPCIONAL DE URL DE DATABRICKS AI/BI DASHBOARD (IFRAME)
   * ============================================================================
   */
  databricksUrl: string = '';

  /** URL sanitizada de forma segura para usar en el atributo [src] del <iframe> */
  safeDatabricksUrl: SafeResourceUrl | null = null;

  /** Estado de carga visual del iframe */
  cargando: boolean = false;

  /** Indicador de pantalla completa (API nativa o fallback CSS) */
  esPantallaCompleta: boolean = false;

  /** Mensaje de validación en caso de que la URL no cumpla los requisitos de seguridad */
  errorValidacion: string = '';

  /** Campo auxiliar en la vista para previsualizar URLs temporalmente */
  urlPrueba: string = '';

  /** Registro de la última recarga del dashboard */
  ultimaActualizacion: Date = new Date();

  ngOnInit(): void {
    this.inicializarDashboard();
    this.cargarMetricasDatabricks(false);
  }

  ngOnDestroy(): void {
    this.destruirGraficas();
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

  cambiarModo(modo: 'metricas' | 'embed'): void {
    this.modoVista = modo;
    this.cdr.markForCheck();
    if (modo === 'metricas' && this.tieneDatosAnalitica) {
      setTimeout(() => this.renderizarGraficas(), 50);
    }
  }

  cargarMetricasDatabricks(refresh: boolean = false): void {
    if (!this.analiticaService) return;

    this.cargandoMetricas = true;
    this.errorMetricas = '';
    this.cdr.markForCheck();

    this.analiticaService.obtenerResumen(refresh).subscribe({
      next: (res) => {
        this.datosAnalitica = res;
        this.cargandoMetricas = false;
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
    this.cdr.markForCheck();

    this.analiticaService.sincronizar().subscribe({
      next: (res) => {
        this.sincronizando = false;
        this.datosAnalitica = res.analitica;
        this.ultimaActualizacion = new Date();
        const tablas = res.sincronizacion?.tablas || {};
        this.mensajeSincronizacion =
          `Sincronizado en ${res.sincronizacion.catalog}.${res.sincronizacion.schema} ` +
          `(${tablas['peticiones_diario'] ?? 0} reg. peticiones, ${tablas['atenciones_diario'] ?? 0} reg. atenciones).`;
        this.cdr.markForCheck();
        if (this.modoVista === 'metricas' && this.tieneDatosAnalitica) {
          setTimeout(() => this.renderizarGraficas(), 50);
        }
      },
      error: (err) => {
        this.sincronizando = false;
        this.errorMetricas =
          err?.error?.detail ||
          'No fue posible sincronizar los datos hacia Databricks.';
        this.cdr.markForCheck();
      },
    });
  }

  get porcentajeResolucionPeticiones(): number {
    const kpis = this.datosAnalitica?.kpis;
    if (!kpis || kpis.total_peticiones <= 0) return 0;
    return Math.round((kpis.casos_atendidos / kpis.total_peticiones) * 100);
  }

  private destruirGraficas(): void {
    this.chartTendencia?.destroy();
    this.chartEstados?.destroy();
    this.chartTipos?.destroy();
    this.chartEspecies?.destroy();
    this.chartTendencia = undefined;
    this.chartEstados = undefined;
    this.chartTipos = undefined;
    this.chartEspecies = undefined;
  }

  private renderizarGraficas(): void {
    this.destruirGraficas();
    const datos = this.datosAnalitica;
    if (!datos || !this.tieneDatosAnalitica) return;

    const paleta = ['#4141A5', '#170B3D', '#F5C842', '#067647', '#0284C7', '#D97706', '#DC2626', '#64748B'];

    const ctxTend = this.chartTendenciaCanvas?.nativeElement?.getContext('2d');
    if (ctxTend && datos.peticiones_tendencia_diaria.length > 0) {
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
              backgroundColor: '#F5C842',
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

  /**
   * Valida que la URL sea segura (HTTPS) y la sanitiza mediante DomSanitizer.
   */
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

  /**
   * Disparado cuando el <iframe> finaliza la carga del dashboard.
   */
  onIframeLoaded(): void {
    this.cargando = false;
    this.cdr.markForCheck();
  }

  /**
   * Recarga el iframe de Databricks sin recargar la aplicación completa de Angular.
   */
  actualizarVista(): void {
    if (this.modoVista === 'metricas') {
      this.cargarMetricasDatabricks(true);
      return;
    }

    if (!this.safeDatabricksUrl) return;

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

  /**
   * Alterna el modo de pantalla completa utilizando la API nativa de Fullscreen
   * con fallback reactivo a clases CSS si el navegador restringe la API.
   */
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

  /**
   * Sincroniza el estado cuando el usuario sale de pantalla completa mediante la tecla ESC.
   */
  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    this.esPantallaCompleta = !!document.fullscreenElement;
    this.cdr.markForCheck();
  }

  /**
   * Permite probar un enlace ingresado en la interfaz sin tocar el código fuente.
   */
  probarEnlace(): void {
    const enlace = this.urlPrueba.trim();
    if (enlace) {
      this.databricksUrl = enlace;
      this.inicializarDashboard();
    }
  }
}
