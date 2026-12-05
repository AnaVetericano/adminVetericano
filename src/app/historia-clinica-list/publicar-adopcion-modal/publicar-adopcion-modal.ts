import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface PublicacionAdopcionPayload {
  descripcion: string;
  fotos: File[];
}

interface FotoPrevia {
  archivo: File;
  url: string;
}

const TIPOS_IMAGEN_PERMITIDOS = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PESO_BYTES = 5 * 1024 * 1024;
const MAX_FOTOS = 2;
const MAX_DESCRIPCION = 2000;

@Component({
  selector: 'app-publicar-adopcion-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './publicar-adopcion-modal.html'
})
export class PublicarAdopcionModal implements OnInit, OnDestroy {
  readonly nombre = input<string>('');
  readonly especie = input<string>('');
  readonly raza = input<string>('');
  readonly edad = input<string>('Sin dato');
  readonly sexo = input<string>('');
  readonly descripcionInicial = input<string>('');
  readonly enviando = input<boolean>(false);

  readonly confirmar = output<PublicacionAdopcionPayload>();
  readonly cancelar = output<void>();

  descripcion = '';
  fotosPrevias: FotoPrevia[] = [];
  errorFoto = '';
  readonly maxDescripcion = MAX_DESCRIPCION;

  ngOnInit(): void {
    // El modal se crea cada vez que se abre: basta con tomar el texto inicial una vez.
    this.descripcion = this.descripcionInicial() || '';
  }

  get descripcionValida(): boolean {
    const limpio = this.descripcion.trim();
    return limpio.length > 0 && this.descripcion.length <= MAX_DESCRIPCION;
  }

  get formularioValido(): boolean {
    return this.descripcionValida && this.fotosPrevias.length >= 1 && this.fotosPrevias.length <= MAX_FOTOS;
  }

  alSeleccionarFotos(evento: Event): void {
    const inputEl = evento.target as HTMLInputElement | null;
    const archivos = inputEl?.files ? Array.from(inputEl.files) : [];
    if (inputEl) {
      inputEl.value = '';
    }
    if (archivos.length === 0) {
      return;
    }

    this.errorFoto = '';

    for (const archivo of archivos) {
      if (!TIPOS_IMAGEN_PERMITIDOS.has(archivo.type)) {
        this.errorFoto = 'Solo JPG, PNG o WEBP.';
        return;
      }
      if (archivo.size > MAX_PESO_BYTES) {
        this.errorFoto = 'Cada foto debe pesar máximo 5 MB.';
        return;
      }
    }

    if (this.fotosPrevias.length + archivos.length > MAX_FOTOS) {
      this.errorFoto = 'Máximo 2 fotos.';
      return;
    }

    for (const archivo of archivos) {
      const url = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(archivo)
        : '';
      this.fotosPrevias.push({ archivo, url });
    }
  }

  quitarFoto(indice: number): void {
    const [eliminada] = this.fotosPrevias.splice(indice, 1);
    if (eliminada?.url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(eliminada.url);
    }
    if (this.fotosPrevias.length === 0) {
      this.errorFoto = 'Agrega al menos 1 foto.';
    } else {
      this.errorFoto = '';
    }
  }

  onCancelar(): void {
    if (this.enviando()) return;
    this.cancelar.emit();
  }

  onConfirmar(): void {
    if (this.enviando()) return;
    if (this.fotosPrevias.length === 0) {
      this.errorFoto = 'Agrega al menos 1 foto.';
      return;
    }
    if (!this.formularioValido) {
      return;
    }
    this.confirmar.emit({
      descripcion: this.descripcion.trim(),
      fotos: this.fotosPrevias.map((item) => item.archivo)
    });
  }

  ngOnDestroy(): void {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      for (const item of this.fotosPrevias) {
        if (item.url) {
          URL.revokeObjectURL(item.url);
        }
      }
    }
    this.fotosPrevias = [];
  }
}
