const TIPOS_IMAGEN_PERMITIDOS = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_PESO_BYTES = 15 * 1024 * 1024;

/**
 * Reduce y comprime una imagen a JPEG asegurando que su lado mayor no supere `maxLado`
 * sin ampliar imágenes más pequeñas.
 */
export function reducirImagen(file: File, maxLado = 1280, calidad = 0.8): Promise<string> {
  if (!file) {
    return Promise.reject(new Error('No se pudo leer la imagen.'));
  }

  const tipo = String(file.type || '').toLowerCase();
  if (!TIPOS_IMAGEN_PERMITIDOS.has(tipo)) {
    return Promise.reject(new Error('Solo JPG, PNG o WEBP.'));
  }

  if (file.size > MAX_PESO_BYTES) {
    return Promise.reject(new Error('La imagen es demasiado grande (máximo 15 MB).'));
  }

  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return Promise.reject(new Error('No se pudo leer la imagen.'));
  }

  const objectUrl = URL.createObjectURL(file);
  const revocarUrl = () => {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
  };

  return new Promise<string>((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      try {
        const anchoOriginal = img.naturalWidth || img.width;
        const altoOriginal = img.naturalHeight || img.height;
        if (!anchoOriginal || !altoOriginal || anchoOriginal <= 0 || altoOriginal <= 0) {
          reject(new Error('No se pudo leer la imagen.'));
          return;
        }

        const ladoMayor = Math.max(anchoOriginal, altoOriginal);
        const escala = ladoMayor > maxLado ? maxLado / ladoMayor : 1;
        const anchoDestino = Math.max(1, Math.round(anchoOriginal * escala));
        const altoDestino = Math.max(1, Math.round(altoOriginal * escala));

        const canvas = document.createElement('canvas');
        canvas.width = anchoDestino;
        canvas.height = altoDestino;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo leer la imagen.'));
          return;
        }

        ctx.drawImage(img, 0, 0, anchoDestino, altoDestino);
        resolve(canvas.toDataURL('image/jpeg', calidad));
      } catch {
        reject(new Error('No se pudo leer la imagen.'));
      } finally {
        revocarUrl();
      }
    };

    img.onerror = () => {
      revocarUrl();
      reject(new Error('No se pudo leer la imagen.'));
    };

    img.src = objectUrl;
  });
}
