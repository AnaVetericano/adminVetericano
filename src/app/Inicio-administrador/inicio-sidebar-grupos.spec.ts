import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { AlertasDuplicadosService } from '../services/alertas-duplicados.service';
import { AuthService } from '../services/auth';
import { NotificacionesRealtimeService } from '../services/notificaciones-realtime.service';
import { InicioAdministradorComponent } from './Inicio-administrador';

@Component({ standalone: true, template: '' })
class RutaVaciaComponent {}

const ROLES = { admin: 1, juridico: 2, veterinario: 3 } as const;
const NOMBRES = { admin: 'Administrador', juridico: 'Jurídico', veterinario: 'Veterinario' } as const;

/** Barra lateral agrupada: grupos plegables, uno abierto a la vez, y el activo se abre solo. */
describe('Barra lateral · grupos plegables', () => {
  const crear = async (rol: keyof typeof ROLES, url = '/inicio-admin') => {
    const idRol = ROLES[rol];
    await TestBed.configureTestingModule({
      imports: [InicioAdministradorComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: RutaVaciaComponent }]),
        {
          provide: AuthService,
          useValue: {
            isSuperAdmin: () => false,
            isAdmin: () => idRol === 1,
            isJuridico: () => idRol === 2,
            isVeterinario: () => idRol === 3,
            hasRole: (roles: string[]) => roles.includes(NOMBRES[rol]),
            userRole: () => NOMBRES[rol],
            currentUser: () => ({ nombre: 'Tester', id_rol: idRol }),
            logout: () => {},
          },
        },
        {
          provide: AlertasDuplicadosService,
          useValue: { puedeGestionarAlertas: () => false, totalPendientes: () => 0, limpiarEstado: () => {} },
        },
        { provide: NotificacionesRealtimeService, useValue: { habilitado: false, iniciar: () => {}, detener: () => {} } },
      ],
    }).compileComponents();
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(InicioAdministradorComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const titulosGrupos = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('button.nav-grupo')).map(b => b.getAttribute('title'));

  afterEach(() => TestBed.resetTestingModule());

  it('Administrador: muestra Clínica, Comunidad e Inventario y compras con Publicaciones de adopción', async () => {
    const fixture = await crear('admin');
    const el = fixture.nativeElement as HTMLElement;
    expect(titulosGrupos(el)).toEqual(['Clínica', 'Comunidad', 'Inventario y compras']);
    const enlaces = Array.from(el.querySelectorAll('aside nav a')).map(a => a.textContent?.trim());
    expect(enlaces).toContain('Adopciones');
    expect(enlaces).toContain('Publicaciones de adopción');
    expect(enlaces.indexOf('Publicaciones de adopción')).toBe(enlaces.indexOf('Adopciones') + 1);
  });

  it('abre solo el grupo de la pantalla actual y lo resalta', async () => {
    const fixture = await crear('admin', '/inicio-admin/patologias');
    const c = fixture.componentInstance;
    expect(c.grupoAbierto).toBe('clinica');
    expect(c.grupoContieneRuta('clinica')).toBe(true);
    expect(c.grupoContieneRuta('inventario')).toBe(false);
  });

  it('"inventario" no confunde Inventario con Inventario Veterinario', async () => {
    const fixture = await crear('veterinario', '/inicio-admin/inventario-veterinario');
    expect(fixture.componentInstance.grupoAbierto).toBe('clinica');
  });

  it('solo un grupo abierto a la vez', async () => {
    const fixture = await crear('admin');
    const c = fixture.componentInstance;
    c.alternarGrupo('comunidad');
    expect(c.grupoAbierto).toBe('comunidad');
    c.alternarGrupo('inventario');
    expect(c.grupoAbierto).toBe('inventario');
    c.alternarGrupo('inventario');
    expect(c.grupoAbierto).toBeNull();
  });

  it('Veterinario: solo el grupo Clínica', async () => {
    const fixture = await crear('veterinario');
    expect(titulosGrupos(fixture.nativeElement)).toEqual(['Clínica']);
  });

  it('Jurídico: sin grupos y con Adopciones y Publicaciones de adopción visibles', async () => {
    const fixture = await crear('juridico');
    const el = fixture.nativeElement as HTMLElement;
    expect(titulosGrupos(el)).toEqual([]);
    const enlaces = Array.from(el.querySelectorAll('aside nav a')).map(a => a.textContent?.trim());
    expect(enlaces).toEqual(['Dashboard Jurídico', 'Adopciones', 'Publicaciones de adopción', 'Inventario CBA', 'Peticiones']);
  });
});
