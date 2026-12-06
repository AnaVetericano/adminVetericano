import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Swal from 'sweetalert2';

import { ActaSeresSintientes } from './acta-seres-sintientes';

describe('ActaSeresSintientes · foto del paciente en modal', () => {
  let component: ActaSeresSintientes;
  let swalSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    localStorage.clear();

    await TestBed.configureTestingModule({
      imports: [ActaSeresSintientes],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    swalSpy = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true } as any);
    const fixture = TestBed.createComponent(ActaSeresSintientes);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  // La reducción de la imagen está cubierta en utils/reducir-imagen.spec.ts; aquí solo se prueba el cableado.
  it('dragover activa arrastrandoFotoPaciente y drop lo limpia y entrega el archivo a cargarFotoNuevoPaciente', async () => {
    const archivo = new File(['img'], 'paciente.jpg', { type: 'image/jpeg' });
    const cargarSpy = vi.spyOn(component, 'cargarFotoNuevoPaciente').mockResolvedValue();

    const dragOverEvent = { preventDefault: vi.fn() } as unknown as DragEvent;
    component.onDragOverFotoNuevoPaciente(dragOverEvent);
    expect(dragOverEvent.preventDefault).toHaveBeenCalled();
    expect(component.arrastrandoFotoPaciente).toBe(true);

    const dropEvent = {
      preventDefault: vi.fn(),
      dataTransfer: { files: [archivo] }
    } as unknown as DragEvent;

    await component.onDropFotoNuevoPaciente(dropEvent);

    expect(dropEvent.preventDefault).toHaveBeenCalled();
    expect(component.arrastrandoFotoPaciente).toBe(false);
    expect(cargarSpy).toHaveBeenCalledTimes(1);
    expect(cargarSpy).toHaveBeenCalledWith(archivo);
  });

  it('dragleave desactiva arrastrandoFotoPaciente', () => {
    component.arrastrandoFotoPaciente = true;
    const dragLeaveEvent = { preventDefault: vi.fn() } as unknown as DragEvent;

    component.onDragLeaveFotoNuevoPaciente(dragLeaveEvent);

    expect(dragLeaveEvent.preventDefault).toHaveBeenCalled();
    expect(component.arrastrandoFotoPaciente).toBe(false);
  });

  it('onFotoNuevoPacienteSeleccionada llama cargarFotoNuevoPaciente y limpia el input', async () => {
    const archivo = new File(['img'], 'paciente.png', { type: 'image/png' });
    const cargarSpy = vi.spyOn(component, 'cargarFotoNuevoPaciente').mockResolvedValue();
    const input = {
      files: [archivo],
      value: 'C:\\fakepath\\paciente.png'
    } as unknown as HTMLInputElement;

    await component.onFotoNuevoPacienteSeleccionada({ target: input });

    expect(cargarSpy).toHaveBeenCalledWith(archivo);
    expect(input.value).toBe('');
  });

  it('cargarFotoNuevoPaciente muestra alerta con un tipo no permitido y apaga cargandoFotoPaciente', async () => {
    // reducirImagen rechaza el GIF antes de intentar cargarlo.
    const archivo = new File(['bad'], 'archivo.gif', { type: 'image/gif' });

    await component.cargarFotoNuevoPaciente(archivo);

    expect(component.cargandoFotoPaciente).toBe(false);
    expect(component.nuevoPacienteModal.fotoUrl).toBe('');
    expect(swalSpy).toHaveBeenCalledTimes(1);
    expect((swalSpy.mock.calls[0][0] as any).icon).toBe('error');
  });

  it('quitarFotoNuevoPaciente vacía fotoUrl y limpia errores', () => {
    component.nuevoPacienteModal.fotoUrl = 'data:image/jpeg;base64,AAA';
    component.errorCargaFotoPaciente = true;
    component.errorUrlFotoPaciente = 'Pega un enlace que empiece por https://';
    component.mostrarUrlFotoPaciente = true;

    component.quitarFotoNuevoPaciente();

    expect(component.nuevoPacienteModal.fotoUrl).toBe('');
    expect(component.errorCargaFotoPaciente).toBe(false);
    expect(component.errorUrlFotoPaciente).toBe('');
    expect(component.mostrarUrlFotoPaciente).toBe(false);
  });

  it('validarUrlFotoNuevoPaciente limpia URLs inválidas y acepta http:// o https://', () => {
    component.nuevoPacienteModal.fotoUrl = 'ftp://ejemplo.com/foto.jpg';
    component.validarUrlFotoNuevoPaciente();
    expect(component.nuevoPacienteModal.fotoUrl).toBe('');
    expect(component.errorUrlFotoPaciente).toBe('Pega un enlace que empiece por https://');

    component.nuevoPacienteModal.fotoUrl = 'ejemplo.com/foto.jpg';
    component.validarUrlFotoNuevoPaciente();
    expect(component.nuevoPacienteModal.fotoUrl).toBe('');
    expect(component.errorUrlFotoPaciente).toBe('Pega un enlace que empiece por https://');

    component.nuevoPacienteModal.fotoUrl = 'https://ejemplo.com/foto.jpg';
    component.validarUrlFotoNuevoPaciente();
    expect(component.nuevoPacienteModal.fotoUrl).toBe('https://ejemplo.com/foto.jpg');
    expect(component.errorUrlFotoPaciente).toBe('');

    component.nuevoPacienteModal.fotoUrl = 'http://ejemplo.com/foto.jpg';
    component.validarUrlFotoNuevoPaciente();
    expect(component.nuevoPacienteModal.fotoUrl).toBe('http://ejemplo.com/foto.jpg');
    expect(component.errorUrlFotoPaciente).toBe('');
  });
});
