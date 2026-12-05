import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PublicacionAdopcionPayload, PublicarAdopcionModal } from './publicar-adopcion-modal';

describe('PublicarAdopcionModal', () => {
  let fixture: ComponentFixture<PublicarAdopcionModal>;
  let component: PublicarAdopcionModal;

  const crearArchivo = (nombre: string, tipo: string, tamanoBytes: number): File => {
    const file = new File(['x'], nombre, { type: tipo });
    Object.defineProperty(file, 'size', { value: tamanoBytes });
    return file;
  };

  const simularSeleccion = (archivos: File[]) => {
    const inputEl = fixture.nativeElement.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(inputEl, 'files', { value: archivos, configurable: true });
    inputEl.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  // Cambios directos a campos del componente: hay que marcar la vista antes de revisar (sin zone.js).
  const refrescar = () => {
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  };

  const botonPublicar = (): HTMLButtonElement => {
    const botones = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    // Mientras envía, el mismo botón dice 'Publicando...'.
    return botones.find((b) => /Publicar en adopción|Publicando\.\.\./.test(b.textContent || ''))!;
  };

  beforeEach(async () => {
    if (!URL.createObjectURL) {
      (URL as any).createObjectURL = vi.fn(() => 'blob:mock-url');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:mock-url');
    }
    if (!URL.revokeObjectURL) {
      (URL as any).revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }

    await TestBed.configureTestingModule({
      imports: [PublicarAdopcionModal]
    }).compileComponents();

    fixture = TestBed.createComponent(PublicarAdopcionModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('nombre', 'Luna');
    fixture.componentRef.setInput('especie', 'Canino');
    fixture.componentRef.setInput('raza', 'Mestizo');
    fixture.componentRef.setInput('edad', '2 años');
    fixture.componentRef.setInput('sexo', 'Hembra');
    fixture.componentRef.setInput('descripcionInicial', 'Luna lista para adopción');
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('muestra los campos de solo lectura y deshabilita publicar sin fotos', () => {
    const inputsDisabled = Array.from(fixture.nativeElement.querySelectorAll('input[disabled]')) as HTMLInputElement[];
    expect(inputsDisabled.map((i) => i.value)).toEqual(['Luna', 'Canino', 'Mestizo', '2 años', 'Hembra']);
    expect(fixture.nativeElement.textContent).toContain('Agrega al menos 1 foto.');
    expect(botonPublicar().disabled).toBe(true);
  });

  it('valida tipo de archivo permitido (solo JPG, PNG o WEBP)', () => {
    simularSeleccion([crearArchivo('doc.pdf', 'application/pdf', 1024)]);
    expect(fixture.nativeElement.textContent).toContain('Solo JPG, PNG o WEBP.');
    expect(component.fotosPrevias.length).toBe(0);
    expect(botonPublicar().disabled).toBe(true);
  });

  it('valida tamaño máximo de 5 MB por foto', () => {
    simularSeleccion([crearArchivo('grande.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1)]);
    expect(fixture.nativeElement.textContent).toContain('Cada foto debe pesar máximo 5 MB.');
    expect(component.fotosPrevias.length).toBe(0);
    expect(botonPublicar().disabled).toBe(true);
  });

  it('valida máximo 2 fotos y muestra error al intentar agregar una tercera', () => {
    const f1 = crearArchivo('f1.jpg', 'image/jpeg', 1024);
    const f2 = crearArchivo('f2.png', 'image/png', 1024);
    const f3 = crearArchivo('f3.webp', 'image/webp', 1024);

    simularSeleccion([f1, f2]);
    expect(component.fotosPrevias.length).toBe(2);
    expect(botonPublicar().disabled).toBe(false);

    simularSeleccion([f3]);
    expect(fixture.nativeElement.textContent).toContain('Máximo 2 fotos.');
    expect(component.fotosPrevias.length).toBe(2);
  });

  it('permite quitar una foto, revoca su object URL y deshabilita si queda sin fotos', () => {
    const f1 = crearArchivo('f1.jpg', 'image/jpeg', 1024);
    simularSeleccion([f1]);
    expect(botonPublicar().disabled).toBe(false);

    const btnQuitar = fixture.nativeElement.querySelector('button[aria-label="Quitar foto"]') as HTMLButtonElement;
    btnQuitar.click();
    fixture.detectChanges();

    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(component.fotosPrevias.length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Agrega al menos 1 foto.');
    expect(botonPublicar().disabled).toBe(true);
  });

  it('deshabilita publicar si la descripción está vacía o si enviando es true', () => {
    const f1 = crearArchivo('f1.jpg', 'image/jpeg', 1024);
    simularSeleccion([f1]);
    expect(botonPublicar().disabled).toBe(false);

    component.descripcion = '   ';
    refrescar();
    expect(botonPublicar().disabled).toBe(true);

    component.descripcion = 'Descripción válida';
    fixture.componentRef.setInput('enviando', true);
    refrescar();
    expect(botonPublicar().disabled).toBe(true);
  });

  it('emite {descripcion, fotos} al confirmar con datos válidos', () => {
    const emitidos: PublicacionAdopcionPayload[] = [];
    component.confirmar.subscribe((val) => emitidos.push(val));

    const f1 = crearArchivo('f1.jpg', 'image/jpeg', 1024);
    simularSeleccion([f1]);
    component.descripcion = '  Luna recuperada y sociable  ';
    refrescar();

    botonPublicar().click();
    expect(emitidos.length).toBe(1);
    expect(emitidos[0].descripcion).toBe('Luna recuperada y sociable');
    expect(emitidos[0].fotos).toEqual([f1]);
  });
});
