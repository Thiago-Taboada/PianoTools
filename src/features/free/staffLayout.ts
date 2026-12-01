import type { Clef, ClefMode } from '../../core/music/types';

// Geometría COMPARTIDA por FreeStaff (fondo) y FreeNoteGlyph (notas): ambos SVG
// usan estos valores para que cada nota caiga sobre su línea/espacio real.
export const BASE_WIDTH = 620;
export const BASE_HEIGHT = 340;
// Margen izquierdo para la llave que une los dos pentagramas en «Ambas».
export const STAVE_X = 40;
export const STAVE_WIDTH = 540;

/** Do4: desde aquí hacia arriba va en clave de sol en el sistema doble. */
const MIDDLE_C = 60;

export interface StaveSlot {
  clef: Clef;
  /** Y del stave VexFlow (las líneas empiezan ~40 px más abajo). */
  y: number;
}

/** Pentagramas a dibujar: uno centrado, o sol arriba y fa abajo (piano). */
export function stavesFor(mode: ClefMode): StaveSlot[] {
  if (mode === 'both') {
    return [
      { clef: 'treble', y: 20 },
      { clef: 'bass', y: 120 },
    ];
  }
  return [{ clef: mode, y: 70 }];
}

/** Pentagrama donde se dibuja una altura: en el sistema doble, Do4+ en sol. */
export function staveForPitch(mode: ClefMode, pitch: number): StaveSlot {
  const staves = stavesFor(mode);
  const clef: Clef = pitch >= MIDDLE_C ? 'treble' : 'bass';
  return staves.find((stave) => stave.clef === clef) ?? staves[0];
}
