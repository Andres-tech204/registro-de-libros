/** Fuente de aleatoriedad: `crypto` del entorno (se puede sustituir en los tests). */
interface RandomSource {
  /** Rellena `array` con bytes aleatorios. */
  getRandomValues(array: Uint8Array<ArrayBuffer>): unknown;
  randomUUID?: () => string;
}

/**
 * Id único (UUID v4). `crypto.randomUUID` solo existe en contextos seguros (HTTPS o
 * localhost); por HTTP en la red local se genera con `getRandomValues`, que sí existe.
 */
export function newId(source: RandomSource = globalThis.crypto as RandomSource): string {
  if (typeof source.randomUUID === 'function') return source.randomUUID();
  const bytes = new Uint8Array(16);
  source.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40; // versión 4
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80; // variante RFC 4122
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
