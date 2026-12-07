import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reducirImagen } from './reducir-imagen';

describe('reducirImagen', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-imagen');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('rechaza archivos con tipo no permitido', async () => {
    const archivoPdf = new File(['contenido'], 'archivo.pdf', { type: 'application/pdf' });
    await expect(reducirImagen(archivoPdf)).rejects.toThrow('Solo JPG, PNG o WEBP.');

    const archivoGif = new File(['gif'], 'animado.gif', { type: 'image/gif' });
    await expect(reducirImagen(archivoGif)).rejects.toThrow('Solo JPG, PNG o WEBP.');
  });

  it('rechaza imágenes que superan 15 MB', async () => {
    const archivoGrande = new File(['x'], 'grande.jpg', { type: 'image/jpeg' });
    Object.defineProperty(archivoGrande, 'size', { value: 15 * 1024 * 1024 + 1 });

    await expect(reducirImagen(archivoGrande)).rejects.toThrow('La imagen es demasiado grande (máximo 15 MB).');
  });

  it('rechaza si la imagen falla al cargar y revoca el object URL', async () => {
    class MockImageError {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => {
          this.onerror?.();
        });
      }
    }
    vi.stubGlobal('Image', MockImageError);

    const archivo = new File(['corrupto'], 'danada.png', { type: 'image/png' });
    await expect(reducirImagen(archivo)).rejects.toThrow('No se pudo leer la imagen.');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-imagen');
  });

  it('reduce proporcionalmente respetando maxLado y retorna data:image/jpeg', async () => {
    class MockImageGrande {
      width = 2560;
      height = 1280;
      naturalWidth = 2560;
      naturalHeight = 1280;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal('Image', MockImageGrande);

    const drawImage = vi.fn();
    const toDataURL = vi.fn().mockReturnValue('data:image/jpeg;base64,reducida');
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({ drawImage }),
      toDataURL
    } as unknown as HTMLCanvasElement;

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName.toLowerCase() === 'canvas') {
        return fakeCanvas;
      }
      return originalCreateElement(tagName);
    }) as typeof document.createElement);

    const archivo = new File(['datos'], 'foto.png', { type: 'image/png' });
    const resultado = await reducirImagen(archivo, 1280, 0.8);

    expect(resultado.startsWith('data:image/jpeg')).toBe(true);
    expect(fakeCanvas.width).toBe(1280);
    expect(fakeCanvas.height).toBe(640);
    expect(drawImage).toHaveBeenCalledWith(expect.any(MockImageGrande), 0, 0, 1280, 640);
    expect(toDataURL).toHaveBeenCalledWith('image/jpeg', 0.8);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-imagen');
  });

  it('no amplía imágenes cuyo lado mayor ya es menor o igual a maxLado', async () => {
    class MockImagePequena {
      width = 600;
      height = 800;
      naturalWidth = 600;
      naturalHeight = 800;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal('Image', MockImagePequena);

    const drawImage = vi.fn();
    const toDataURL = vi.fn().mockReturnValue('data:image/jpeg;base64,igual');
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn().mockReturnValue({ drawImage }),
      toDataURL
    } as unknown as HTMLCanvasElement;

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName.toLowerCase() === 'canvas') {
        return fakeCanvas;
      }
      return originalCreateElement(tagName);
    }) as typeof document.createElement);

    const archivo = new File(['datos'], 'pequena.webp', { type: 'image/webp' });
    const resultado = await reducirImagen(archivo, 1280, 0.8);

    expect(resultado.startsWith('data:image/jpeg')).toBe(true);
    expect(fakeCanvas.width).toBe(600);
    expect(fakeCanvas.height).toBe(800);
    expect(drawImage).toHaveBeenCalledWith(expect.any(MockImagePequena), 0, 0, 600, 800);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-imagen');
  });
});
