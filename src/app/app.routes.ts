import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { Medicamentos } from './crear-medicamentos/crear-medicamentos';
import { Especies } from './especies/especies';
import { Landepage } from './landepage/landepage';
import { Landingpage } from './landingpage/landingpage';
import { Register } from './register/register';

import { InicioAdministradorComponent } from './Inicio-administrador/Inicio-administrador';
import { InicioDeSesionAdministradorComponent } from './inicio-de-sesion-administrador/inicio-de-sesion-administrador';
import { Patologias } from './patologias/patologias';
import { ExamenesClinicos } from './examenes-clinicos/examenes-clinicos';
import { UsuariosRoles } from './usuarios-roles/usuarios-roles';
import { Graficas } from './graficas/graficas';
import { Peticion } from './peticion/peticion';
import { Voluntarios } from './voluntarios/voluntarios';
import { EventosVoluntariado } from './eventos-voluntariado/eventos-voluntariado';
import { Adopciones } from './adopciones/adopciones';
import { AdopcionesPublicaciones } from './adopciones-publicaciones/adopciones-publicaciones';
import { AdopcionPublicacionDetalle } from './adopcion-publicacion-detalle/adopcion-publicacion-detalle';
import { ActaSeresSintientes } from './acta-seres-sintientes/acta-seres-sintientes';
import { HistoriaClinica2Component } from './historia-clinica/historia-clinica';
import { HistoriaClinicaListComponent } from './historia-clinica-list/historia-clinica-list';
import { Proveedores } from './proveedores/proveedores';
import { authGuard, loginGuard, roleGuard } from './services/auth.guard';
import { pendingChangesGuard } from './services/pending-changes.guard';
import { Compra } from './compra/compra';
import { Inventario } from './inventario/inventario';
import { PerfilComponent } from './perfil/perfil';
import { VeterinaryInventoryComponent } from './veterinary-inventory/veterinary-inventory.component';
import { DashboardJuridicoComponent } from './dashboard-juridico/dashboard-juridico';
import { InventarioJuridicoComponent } from './inventario-juridico/inventario-juridico';
import { DashboardVeterinarioComponent } from './dashboard-veterinario/dashboard-veterinario';
import { SedesComponent } from './sedes/sedes.component';
import { SuperAdminDashboardComponent } from './super-admin-dashboard/super-admin-dashboard';
import { SuperAdminAdministradoresComponent } from './super-admin-administradores/super-admin-administradores';
import { SuperAdminReportesComponent } from './super-admin-reportes/super-admin-reportes';
import { AnaliticaDatabricksComponent } from './analitica-databricks/analitica-databricks';
import { AuthService } from './services/auth';

export const routes: Routes = [
  { path: '', component: Landingpage },
  { path: 'login', component: Landepage },
  { path: 'register', component: Register, canActivate: [loginGuard] },
  { path: 'iniciodesesionadministrador', component: InicioDeSesionAdministradorComponent, canActivate: [loginGuard] },

  {
    path: 'inicio-admin',
    component: InicioAdministradorComponent,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      // Redirección inteligente por rol en la raíz del panel
      {
        path: '',
        pathMatch: 'full',
        redirectTo: () => {
          const auth = inject(AuthService);
          if (auth.isSuperAdmin()) {
            return '/inicio-admin/super-dashboard';
          }
          if (auth.isJuridico()) {
            return '/inicio-admin/dashboard-juridico';
          }
          if (auth.isVeterinario()) {
            return '/inicio-admin/dashboard-veterinario';
          }
          if (auth.isAdmin()) {
            return '/inicio-admin/graficas';
          }
          auth.logout();
          return '/iniciodesesionadministrador';
        }
      },

      // Módulo Administrador / Entrada general
      { path: 'graficas', component: Graficas, canActivate: [roleGuard], data: { roles: ['Administrador'] } },
      { path: 'analitica', component: AnaliticaDatabricksComponent, canActivate: [roleGuard], data: { roles: ['Administrador'] } },
      { path: 'usuarios-roles', component: UsuariosRoles, canActivate: [roleGuard], data: { roles: ['Administrador'] } },
      { path: 'voluntarios', component: Voluntarios, canActivate: [roleGuard], data: { roles: ['Administrador'] } },
      { path: 'eventos-voluntariado', component: EventosVoluntariado, canActivate: [roleGuard], data: { roles: ['Administrador'] } },
      { path: 'adopciones/publicaciones', component: AdopcionesPublicaciones, canActivate: [roleGuard], data: { roles: ['Administrador', 'Jurídico'] } },
      { path: 'adopciones/publicaciones/:id', component: AdopcionPublicacionDetalle, canActivate: [roleGuard], data: { roles: ['Administrador', 'Jurídico'] } },
      { path: 'adopciones', component: Adopciones, canActivate: [roleGuard], data: { roles: ['Administrador', 'Jurídico'] } },
      { path: 'proveedores', component: Proveedores, canActivate: [roleGuard], data: { roles: ['Administrador'] } },
      { path: 'compras', component: Compra, canActivate: [roleGuard], data: { roles: ['Administrador'] } },
      { path: 'inventario', component: Inventario, canActivate: [roleGuard], data: { roles: ['Administrador'] } },

      // Módulo Jurídico
      { path: 'dashboard-juridico', component: DashboardJuridicoComponent, canActivate: [roleGuard], data: { roles: ['Administrador', 'Jurídico'] } },
      { path: 'inventario-juridico', component: InventarioJuridicoComponent, canActivate: [roleGuard], data: { roles: ['Administrador', 'Jurídico'] } },

      // Módulo Veterinario (y Administrador con acceso de supervisión)
      { path: 'dashboard-veterinario', component: DashboardVeterinarioComponent, canActivate: [roleGuard], data: { roles: ['Veterinario', 'Administrador'] } },
      { path: 'inventario-veterinario', component: VeterinaryInventoryComponent, canActivate: [roleGuard], data: { roles: ['Veterinario', 'Administrador'] } },
      { path: 'acta-seres-sintientes', component: ActaSeresSintientes, canActivate: [roleGuard], data: { roles: ['Veterinario', 'Administrador'] } },
      { path: 'historias-clinicas', component: HistoriaClinicaListComponent, canActivate: [roleGuard], data: { roles: ['Veterinario', 'Administrador'] } },
      { path: 'historia-clinica/lista', component: HistoriaClinicaListComponent, canActivate: [roleGuard], data: { roles: ['Veterinario', 'Administrador'] } },
      { path: 'historia-clinica2', component: HistoriaClinica2Component, canActivate: [roleGuard], canDeactivate: [pendingChangesGuard], data: { roles: ['Veterinario', 'Administrador'] } },
      { path: 'historia-clinica/editar/:id', component: HistoriaClinica2Component, canActivate: [roleGuard], canDeactivate: [pendingChangesGuard], data: { roles: ['Veterinario', 'Administrador'] } },
      { path: 'historia-clinica/editar', component: HistoriaClinica2Component, canActivate: [roleGuard], canDeactivate: [pendingChangesGuard], data: { roles: ['Veterinario', 'Administrador'] } },

      // Módulo Super Administrador (Exclusivo - Rol 5)
      { path: 'super-dashboard', component: SuperAdminDashboardComponent, canActivate: [roleGuard], data: { roles: ['Super Administrador'] } },
      { path: 'administradores', component: SuperAdminAdministradoresComponent, canActivate: [roleGuard], data: { roles: ['Super Administrador'] } },
      { path: 'sedes', component: SedesComponent, canActivate: [roleGuard], data: { roles: ['Super Administrador'] } },
      { path: 'reportes', component: SuperAdminReportesComponent, canActivate: [roleGuard], data: { roles: ['Super Administrador'] } },

      // Módulos compartidos / Catálogos clínicos
      { path: 'patologias', component: Patologias, canActivate: [roleGuard], data: { roles: ['Administrador', 'Veterinario'] } },
      { path: 'examenes-clinicos', component: ExamenesClinicos, canActivate: [roleGuard], data: { roles: ['Administrador', 'Veterinario'] } },
      { path: 'especies', component: Especies, canActivate: [roleGuard], data: { roles: ['Administrador', 'Veterinario'] } },
      { path: 'listarmedicamentos', component: Medicamentos, canActivate: [roleGuard], data: { roles: ['Administrador', 'Veterinario'] } },
      { path: 'crear-medicamentos', component: Medicamentos, canActivate: [roleGuard], data: { roles: ['Administrador', 'Veterinario'] } },
      { path: 'peticion', component: Peticion, canActivate: [roleGuard], data: { roles: ['Administrador', 'Veterinario', 'Jurídico'] } },
      { path: 'perfil', component: PerfilComponent, canActivate: [roleGuard], data: { roles: ['Administrador', 'Veterinario', 'Jurídico', 'Super Administrador'] } }
    ]
  },

  { path: 'analitica', redirectTo: 'inicio-admin/analitica', pathMatch: 'full' },

  { path: '**', redirectTo: '' }
];
