import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet, RouterLinkActive, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { AlertasDuplicadosService } from '../services/alertas-duplicados.service';
import { AuthService } from '../services/auth';
import { NotificacionesRealtimeService } from '../services/notificaciones-realtime.service';
import { VeterinaryInventoryService } from '../services/veterinary-inventory.service';
import { AnimalIconComponent } from '../animal-icon/animal-icon';
import { NotificacionesCampanaComponent } from '../notificaciones-campana/notificaciones-campana';
import { EncabezadoPaginaService } from '../page-title/page-title';

@Component({
  selector: 'app-inicio-administrador',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLinkActive,
    RouterLink,
    CommonModule,
    AnimalIconComponent,
    NotificacionesCampanaComponent
  ],
  templateUrl: './Inicio-administrador.html',
  styleUrl: './Inicio-administrador.css'
})
export class InicioAdministradorComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  public authService = inject(AuthService);
  public inventoryService = inject(VeterinaryInventoryService);
  public alertasDuplicadosService = inject(AlertasDuplicadosService);
  public notificacionesRealtime = inject(NotificacionesRealtimeService);
  /** Título de la página activa que se muestra en la barra superior (solo presentación). */
  public encabezadoPagina = inject(EncabezadoPaginaService);

  private alertasMaletinSub: Subscription | null = null;
  private duplicadosIndiceSub: Subscription | null = null;
  private navegacionSub: Subscription | null = null;

  /**
   * Grupos plegables de la barra lateral. Cada grupo lista las rutas de sus apartados
   * (y sus pantallas hijas) para saber cuándo resaltarlo y abrirlo solo.
   */
  private readonly rutasPorGrupo: Record<string, string[]> = {
    clinica: [
      '/inicio-admin/especies',
      '/inicio-admin/examenes-clinicos',
      '/inicio-admin/listarmedicamentos',
      '/inicio-admin/crear-medicamentos',
      '/inicio-admin/patologias',
      '/inicio-admin/acta-seres-sintientes',
      '/inicio-admin/historias-clinicas',
      '/inicio-admin/historia-clinica',
      '/inicio-admin/historia-clinica2',
      '/inicio-admin/inventario-veterinario',
    ],
    comunidad: [
      '/inicio-admin/adopciones',
      '/inicio-admin/adopciones/publicaciones',
      '/inicio-admin/eventos-voluntariado',
      '/inicio-admin/voluntarios',
    ],
    inventario: [
      '/inicio-admin/compras',
      '/inicio-admin/inventario',
      '/inicio-admin/inventario-juridico',
      '/inicio-admin/proveedores',
    ],
  };

  /** Grupo desplegado en la barra lateral (solo uno a la vez). */
  grupoAbierto: string | null = null;
  private rutaActual = '';

  // Control para abrir y cerrar el menú en móviles
  menuAbierto: boolean = false; // UI: en móvil el menú inicia cerrado (en escritorio no aplica)

  // Control para el menú desplegable del perfil en la esquina superior derecha
  menuPerfilAbierto: boolean = false;

  // Control para el menú desplegable de alertas de medicamentos
  menuAlertasAbierto: boolean = false;
  medicamentosAlertas: any[] = [];

  // Datos para mostrar en el perfil del sidebar
  adminUser = {
    avatarUrl: 'images/logoVet.svg'
  };
  logoVetWhite = {
    avatarUrl: 'images/logoVetWhite.svg'
  };

  ngOnInit(): void {
    this.notificacionesRealtime.iniciar();

    this.actualizarRutaActual(this.router.url);
    this.navegacionSub = this.router.events.subscribe(evento => {
      if (evento instanceof NavigationEnd) {
        this.actualizarRutaActual(evento.urlAfterRedirects);
      }
    });

    if (this.authService.isVeterinario()) {
      this.alertasMaletinSub = this.inventoryService.alertasMaletin$.subscribe(alertas => {
        this.medicamentosAlertas = alertas || [];
      });
      if (this.medicamentosAlertas.length === 0) {
        this.cargarAlertasIniciales();
      }
    }

    if (this.puedeVerAlertasDuplicados) {
      this.cargarAlertasDuplicadosIniciales();
    }
  }

  ngOnDestroy(): void {
    this.notificacionesRealtime.detener();
    this.alertasMaletinSub?.unsubscribe();
    this.duplicadosIndiceSub?.unsubscribe();
    this.navegacionSub?.unsubscribe();
  }

  /** Abre o cierra un grupo de la barra lateral; al abrir uno se cierra el anterior. */
  alternarGrupo(grupo: string): void {
    this.grupoAbierto = this.grupoAbierto === grupo ? null : grupo;
  }

  /** Indica si la pantalla actual pertenece al grupo (para resaltarlo en la barra). */
  grupoContieneRuta(grupo: string): boolean {
    return this.grupoDeRuta(this.rutaActual) === grupo;
  }

  private actualizarRutaActual(url: string): void {
    this.rutaActual = (url || '').split(/[?#]/)[0];
    const grupo = this.grupoDeRuta(this.rutaActual);
    if (grupo) {
      this.grupoAbierto = grupo;
    }
  }

  private grupoDeRuta(ruta: string): string | null {
    for (const [grupo, rutas] of Object.entries(this.rutasPorGrupo)) {
      if (rutas.some(r => ruta === r || ruta.startsWith(r + '/'))) {
        return grupo;
      }
    }
    return null;
  }

  get puedeVerAlertasDuplicados(): boolean {
    return this.alertasDuplicadosService.puedeGestionarAlertas();
  }

  get totalAlertasDuplicadosPendientes(): number {
    return this.puedeVerAlertasDuplicados
      ? this.alertasDuplicadosService.totalPendientes()
      : 0;
  }

  cargarAlertasDuplicadosIniciales(): void {
    if (!this.puedeVerAlertasDuplicados) {
      return;
    }
    this.duplicadosIndiceSub?.unsubscribe();
    this.duplicadosIndiceSub = this.alertasDuplicadosService
      .cargarIndiceAlertas({ page_size: 100 }, false)
      .subscribe({
        error: () => {}
      });
  }

  cargarAlertasIniciales(): void {
    const mapearDesdeAlertas = (alertas: any) => {
      const mapa = new Map<number, any>();
      const registrar = (arr: any[] | undefined, nivel: string, extra?: (a: any) => Partial<any>) => {
        for (const a of arr || []) {
          const id = Number(a?.id_medicamento);
          if (!id) continue;
          const prev = mapa.get(id) || {
            id_medicamento: id,
            nombre: a?.nombre || `Medicamento #${id}`,
            saldo_disponible: a?.saldo_disponible ?? 0,
            nivelStock: 'OPTIMO',
            tieneVencidos: false,
            proximoAVencer: false
          };
          if (nivel !== 'OPTIMO') {
            prev.nivelStock = nivel;
          }
          if (a?.saldo_disponible !== undefined) {
            prev.saldo_disponible = a.saldo_disponible;
          }
          if (extra) {
            Object.assign(prev, extra(a));
          }
          mapa.set(id, prev);
        }
      };

      registrar(alertas?.bajos, 'BAJO');
      registrar(alertas?.criticos, 'CRITICO');
      registrar(alertas?.agotados, 'AGOTADO');
      registrar(alertas?.vencidos, 'OPTIMO', () => ({ tieneVencidos: true }));
      registrar(alertas?.proximos_a_vencer, 'OPTIMO', () => ({ proximoAVencer: true }));
      return Array.from(mapa.values());
    };

    if (!this.authService.isVeterinario()) {
      this.inventoryService.obtenerAlertasKit().subscribe({
        next: (alertas) => {
          this.inventoryService.setAlertasMaletin(mapearDesdeAlertas(alertas));
        },
        error: () => {}
      });
      return;
    }

    this.inventoryService.obtenerMiKit().subscribe({
      next: (resp) => {
        const items = resp.items || [];
        this.inventoryService.obtenerAlertasKit().subscribe({
          next: (alertas) => {
            const setAgotados = new Set((alertas?.agotados || []).map(a => a.id_medicamento));
            const setCriticos = new Set((alertas?.criticos || []).map(a => a.id_medicamento));
            const setBajos = new Set((alertas?.bajos || []).map(a => a.id_medicamento));
            const setVencidos = new Set((alertas?.vencidos || []).map(a => a.id_medicamento));
            const setProximos = new Set((alertas?.proximos_a_vencer || []).map(a => a.id_medicamento));

            const list = items
              .map(it => {
                const saldo = it.saldo_disponible || 0;
                let nivel = 'OPTIMO';
                if (saldo === 0 || setAgotados.has(it.id_medicamento)) nivel = 'AGOTADO';
                else if (setCriticos.has(it.id_medicamento) || saldo <= 5) nivel = 'CRITICO';
                else if (setBajos.has(it.id_medicamento) || saldo <= 10) nivel = 'BAJO';

                return {
                  id_medicamento: it.id_medicamento,
                  nombre: it.nombre,
                  saldo_disponible: saldo,
                  nivelStock: nivel,
                  tieneVencidos: setVencidos.has(it.id_medicamento) || (it.saldo_vencido || 0) > 0,
                  proximoAVencer: setProximos.has(it.id_medicamento)
                };
              })
              .filter(m => m.nivelStock !== 'OPTIMO' || m.tieneVencidos || m.proximoAVencer);

            this.inventoryService.setAlertasMaletin(list);
          },
          error: () => {}
        });
      },
      error: () => {}
    });
  }

  get totalMedicamentosAlertas(): number {
    return this.medicamentosAlertas.length;
  }

  toggleMenuAlertas(): void {
    this.menuAlertasAbierto = !this.menuAlertasAbierto;
    if (this.menuAlertasAbierto) {
      this.menuPerfilAbierto = false;
    }
  }

  cerrarMenuAlertas(): void {
    this.menuAlertasAbierto = false;
  }

  toggleMenuPerfil(): void {
    this.menuPerfilAbierto = !this.menuPerfilAbierto;
    if (this.menuPerfilAbierto) {
      this.menuAlertasAbierto = false;
    }
  }

  cerrarMenuPerfil(): void {
    this.menuPerfilAbierto = false;
  }

  irAMaletinConMedicamento(m?: any): void {
    this.cerrarMenuAlertas();
    this.router.navigate(['/inicio-admin/dashboard-veterinario'], {
      queryParams: {
        tab: 'maletin',
        buscar: m ? m.nombre : undefined
      }
    });
  }

  onLogout(): void {
    this.cerrarMenuPerfil();
    Swal.fire({
      title: 'Cerrar sesión',
      text: 'Se cerrará la sesión activa en este dispositivo.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Cerrar sesión',
      cancelButtonText: 'Cancelar'
    }).then((result) => {
      if (result.isConfirmed) {
        this.authService.logout();
        this.alertasDuplicadosService.limpiarEstado();
        this.router.navigate(['/']);
      }
    });
  }
}

