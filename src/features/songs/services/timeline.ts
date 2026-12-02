import type { NoteEvent } from '../../../core/music/types';

/** Notas que empiezan juntas (acorde) y deben tocarse a la vez en modo espera. */
export interface NoteGroup {
  time: number;
  pitches: number[];
}

// Notas que empiezan a menos de esto (s) se consideran el mismo acorde: los
// MIDI tocados a mano rara vez caen exactamente en el mismo instante.
const CHORD_WINDOW_S = 0.03;

/** Agrupa notas (ordenadas por `start`) en acordes por instante de inicio. */
export function groupByOnset(notes: NoteEvent[]): NoteGroup[] {
  const groups: NoteGroup[] = [];
  for (const note of notes) {
    const last = groups[groups.length - 1];
    if (last && note.start - last.time <= CHORD_WINDOW_S) {
      if (!last.pitches.includes(note.pitch)) {
        last.pitches.push(note.pitch);
      }
    } else {
      groups.push({ time: note.start, pitches: [note.pitch] });
    }
  }
  return groups;
}

/** Alturas que suenan en el instante `time` (s), ordenadas. */
export function pitchesSoundingAt(notes: NoteEvent[], time: number): number[] {
  const pitches = new Set<number>();
  for (const note of notes) {
    if (note.start > time) {
      break; // `notes` va ordenado por inicio
    }
    if (time < note.start + note.duration) {
      pitches.add(note.pitch);
    }
  }
  return [...pitches].sort((a, b) => a - b);
}

/** Fin de la canción (s): el final de la nota que más tarde acaba. */
export function songEnd(notes: NoteEvent[]): number {
  return notes.reduce((end, note) => Math.max(end, note.start + note.duration), 0);
}

/**
 * Rango del teclado para una canción: al menos Do3–Do6 (el teclado por
 * defecto) y ampliado por octavas completas (de Do a Do) si la canción se sale.
 */
export function keyboardRangeFor(notes: NoteEvent[]): { start: number; end: number } {
  let low = 48;
  let high = 84;
  for (const note of notes) {
    low = Math.min(low, note.pitch);
    high = Math.max(high, note.pitch);
  }
  return { start: low - (low % 12), end: high % 12 === 0 ? high : high + 12 - (high % 12) };
}
