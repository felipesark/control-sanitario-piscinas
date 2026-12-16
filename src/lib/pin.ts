// Sin imports locales: tests/pin.test.mjs lo carga directo con Node.

export interface PersonaConPin {
  id: string;
  nombre: string;
  pinHash?: string;
  pinSalt?: string;
}

export const PIN_LARGO = 4;
export const PIN_MAX_FALLOS = 5;
export const PIN_BLOQUEO_MS = 5 * 60 * 1000;

export function pinValido(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LARGO}}$`).test(pin);
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${pin}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function crearPin(pin: string): Promise<{ pinHash: string; pinSalt: string }> {
  if (!pinValido(pin)) throw new Error(`El PIN debe tener ${PIN_LARGO} números.`);
  const pinSalt = crypto.randomUUID();
  return { pinHash: await hashPin(pin, pinSalt), pinSalt };
}

/**
 * Reconoce a quien firma por su PIN: nadie escoge un nombre de una lista.
 * shortcut: un PIN de 4 numeros identifica, no protege (10.000 combinaciones y el hash vive en el
 * dispositivo); el limite de fallos frena el tanteo. Mover a servidor cuando haya cuentas por persona.
 */
export async function identificarPorPin<T extends PersonaConPin>(pin: string, personas: T[]): Promise<T | null> {
  if (!pinValido(pin)) return null;
  for (const p of personas) {
    if (p.pinHash && p.pinSalt && (await hashPin(pin, p.pinSalt)) === p.pinHash) return p;
  }
  return null;
}

export interface EstadoFallos {
  fallos: number;
  bloqueadoHasta: number;
}

/** Suma un fallo; al quinto bloquea la firma en este equipo durante 5 minutos. */
export function registrarFallo(estado: EstadoFallos, ahora: number): EstadoFallos {
  const fallos = estado.fallos + 1;
  return fallos >= PIN_MAX_FALLOS
    ? { fallos: 0, bloqueadoHasta: ahora + PIN_BLOQUEO_MS }
    : { fallos, bloqueadoHasta: estado.bloqueadoHasta };
}
