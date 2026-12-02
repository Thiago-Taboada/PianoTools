import { isBlackKey } from '../../core/music/pitch';

/** Rango por defecto del teclado en pantalla: Do3 (48) – Do6 (84). */
export const DEFAULT_KEY_RANGE = { start: 48, end: 84 };

// Ancho de una tecla negra respecto a una blanca.
const BLACK_WIDTH_RATIO = 0.3;

export interface KeyRect {
  pitch: number;
  black: boolean;
  /** Borde izquierdo y ancho, en % del ancho total del teclado. */
  left: number;
  width: number;
}

/**
 * Posición horizontal de cada tecla entre `start` y `end` (incluidos; `start`
 * debe ser tecla blanca). La comparten `PianoKeyboard` y el piano roll para que
 * cada bloque caiga exactamente sobre su tecla.
 */
export function keyRects(start: number, end: number): KeyRect[] {
  let whiteCount = 0;
  for (let pitch = start; pitch <= end; pitch += 1) {
    if (!isBlackKey(pitch)) {
      whiteCount += 1;
    }
  }
  const whiteWidth = 100 / whiteCount;
  const blackWidth = whiteWidth * BLACK_WIDTH_RATIO;

  const rects: KeyRect[] = [];
  let whiteIndex = 0;
  for (let pitch = start; pitch <= end; pitch += 1) {
    if (isBlackKey(pitch)) {
      // Centrada sobre la junta entre la blanca anterior y la siguiente.
      rects.push({
        pitch,
        black: true,
        left: whiteIndex * whiteWidth - blackWidth / 2,
        width: blackWidth,
      });
    } else {
      rects.push({ pitch, black: false, left: whiteIndex * whiteWidth, width: whiteWidth });
      whiteIndex += 1;
    }
  }
  return rects;
}
