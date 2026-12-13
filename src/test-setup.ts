import { afterEach, beforeEach } from 'vitest';

function crearStorageEnMemoria(): Storage {
  const almacen = new Map<string, string>();
  return {
    get length(): number {
      return almacen.size;
    },
    clear(): void {
      almacen.clear();
    },
    getItem(clave: string): string | null {
      const k = String(clave);
      return almacen.has(k) ? almacen.get(k)! : null;
    },
    key(indice: number): string | null {
      return Array.from(almacen.keys())[indice] ?? null;
    },
    removeItem(clave: string): void {
      almacen.delete(String(clave));
    },
    setItem(clave: string, valor: string): void {
      almacen.set(String(clave), String(valor));
    }
  };
}

function instalarStorageEnMemoria(): void {
  const storage = crearStorageEnMemoria();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    writable: true,
    configurable: true
  });
  if (typeof window !== 'undefined' && window !== (globalThis as unknown)) {
    Object.defineProperty(window, 'localStorage', {
      value: storage,
      writable: true,
      configurable: true
    });
  }
}

instalarStorageEnMemoria();

const esIntegracionE2ELocal = Boolean(
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[
    'VETERICANO_E2E_H1_CONFIG'
  ]
);

if (!esIntegracionE2ELocal) {
  if (typeof globalThis.fetch === 'function') {
    globalThis.fetch = ((input: RequestInfo | URL) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input?.url ?? '';
      return Promise.reject(
        new Error(
          `Petición fetch real bloqueada en pruebas unitarias (${url}). Use provideHttpClientTesting().`
        )
      );
    }) as typeof fetch;
  }

  if (typeof XMLHttpRequest !== 'undefined') {
    XMLHttpRequest.prototype.open = function (_method: string, url: string | URL) {
      const destino = String(url ?? '');
      throw new Error(
        `Petición XHR real bloqueada en pruebas unitarias (${destino}). Use provideHttpClientTesting().`
      );
    } as typeof XMLHttpRequest.prototype.open;
  }
}

beforeEach(() => {
  instalarStorageEnMemoria();
});

afterEach(() => {
  try {
    globalThis.localStorage?.clear?.();
  } catch {
    // Si una prueba reemplazó localStorage por un mock inválido, el siguiente beforeEach lo reinstala.
  }
});
