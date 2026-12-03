import { pitchesForClefRange } from '../../../core/music/pitch';
import { buildChord, CHORD_INTERVALS } from '../../../core/music/chords';
import type { Clef } from '../../../core/music/types';
import type {
  ChordQuality,
  ClefMode,
  DifficultyId,
  DifficultyOption,
  ExerciseKind,
  FlashcardExercise,
  NoteRange,
} from '../types';

export const DIFFICULTIES: DifficultyOption[] = [
  {
    id: 'central',
    label: 'Zona central',
    short: 'Central',
    ranges: { treble: { min: 60, max: 67 }, bass: { min: 53, max: 60 } },
  },
  {
    id: 'full',
    label: 'Toda la clave',
    short: 'Amplio',
    ranges: { treble: pitchesForClefRange('treble'), bass: pitchesForClefRange('bass') },
  },
];

export const DEFAULT_SESSION_LENGTH = 10;

const FALLBACK_DIFFICULTY: DifficultyOption = DIFFICULTIES[0];

export const DEFAULT_NOTES_PER_EXERCISE = 1;
export const MIN_NOTES = 1;
export const MAX_NOTES = 4;

/** Calidades activas por defecto en el modo de acordes. */
export const DEFAULT_CHORD_QUALITIES: ChordQuality[] = ['major', 'minor'];

export function getDifficulty(id: DifficultyId): DifficultyOption {
  return DIFFICULTIES.find((item) => item.id === id) ?? FALLBACK_DIFFICULTY;
}

interface CreateExerciseOptions {
  clefMode: ClefMode;
  notesPerExercise: number;
  avoidPitches?: number[];
  exerciseKind?: ExerciseKind;
  chordQualities?: ChordQuality[];
}

function resolveClef(clefMode: ClefMode): Clef {
  if (clefMode === 'both') {
    return Math.random() < 0.5 ? 'treble' : 'bass';
  }
  return clefMode;
}

function resolveRange(clef: Clef, difficulty: DifficultyOption): NoteRange {
  return difficulty.ranges[clef];
}

/**
 * Rango total de una dificultad con la clave elegida (en «Ambas», la unión de
 * los dos: p. ej. Fa3–Sol4 en la zona central). Para mostrarlo y para el teclado.
 */
export function rangeForClefMode(difficulty: DifficultyOption, clefMode: ClefMode): NoteRange {
  const clefs: Clef[] = clefMode === 'both' ? ['treble', 'bass'] : [clefMode];
  return {
    min: Math.min(...clefs.map((clef) => difficulty.ranges[clef].min)),
    max: Math.max(...clefs.map((clef) => difficulty.ranges[clef].max)),
  };
}

/**
 * Elige una SECUENCIA de `count` alturas dentro del rango (orden = orden de
 * interpretación de la melodía). Se permite repetir notas, pero se evita que
 * TODAS sean iguales cuando hay más de una nota y el rango tiene variedad.
 */
function pickSequencePitches(range: NoteRange, count: number): number[] {
  const span = range.max - range.min + 1;
  const randomPitch = () => range.min + Math.floor(Math.random() * span);

  const pitches = Array.from({ length: count }, randomPitch);

  // Evitar una secuencia de notas todas iguales cuando hay más de una nota.
  if (count > 1 && span > 1 && pitches.every((pitch) => pitch === pitches[0])) {
    let replacement = randomPitch();
    while (replacement === pitches[0]) {
      replacement = randomPitch();
    }
    pitches[pitches.length - 1] = replacement;
  }

  return pitches;
}

function sameSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const setB = new Set(b);
  return a.every((pitch) => setB.has(pitch));
}

/** Igualdad en ORDEN (para no repetir la secuencia exacta anterior). */
function sameSequence(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((pitch, index) => pitch === b[index]);
}

function chordWidth(quality: ChordQuality): number {
  return Math.max(...CHORD_INTERVALS[quality]);
}

/**
 * Raíces posibles de un acorde de ancho `width`: TODAS sus notas dentro del
 * pentagrama de la clave (`pitchesForClefRange`) y el acorde tocando la zona
 * elegida (la raíz puede quedar hasta `width` por debajo de ella). Así
 * «Central» en sol da raíces Do4–Sol4 y en fa Sib2–Fa3, con acordes que suben
 * hasta el Do central; en vez de una sola raíz cuando la zona es estrecha.
 */
export function chordRootRange(clef: Clef, difficulty: DifficultyOption, width: number): NoteRange {
  const zone = difficulty.ranges[clef];
  const staff = pitchesForClefRange(clef);
  const min = Math.max(zone.min - width, staff.min);
  const max = Math.min(zone.max, staff.max - width);
  // Por si un acorde muy ancho no cabe con esa regla: el pentagrama manda.
  return min <= max ? { min, max } : { min: staff.min, max: Math.max(staff.min, staff.max - width) };
}

/**
 * Tramo real de alturas que pueden sonar con estos ajustes: el rango de notas
 * sueltas o, en acordes, de la raíz más grave a la nota más aguda de cualquier
 * calidad elegida. Es lo que muestra la perilla.
 */
export function playableRange(
  difficulty: DifficultyOption,
  clefMode: ClefMode,
  exerciseKind: ExerciseKind,
  chordQualities: ChordQuality[],
): NoteRange {
  if (exerciseKind !== 'chords') {
    return rangeForClefMode(difficulty, clefMode);
  }
  const qualities = chordQualities.length > 0 ? chordQualities : DEFAULT_CHORD_QUALITIES;
  const clefs: Clef[] = clefMode === 'both' ? ['treble', 'bass'] : [clefMode];
  const spans = clefs.flatMap((clef) =>
    qualities.map((quality) => {
      const width = chordWidth(quality);
      const roots = chordRootRange(clef, difficulty, width);
      return { min: roots.min, max: roots.max + width };
    }),
  );
  return {
    min: Math.min(...spans.map((span) => span.min)),
    max: Math.max(...spans.map((span) => span.max)),
  };
}

function createChordExercise(
  difficulty: DifficultyOption,
  options: CreateExerciseOptions,
): FlashcardExercise {
  const clef = resolveClef(options.clefMode);

  const available =
    options.chordQualities && options.chordQualities.length > 0
      ? options.chordQualities
      : DEFAULT_CHORD_QUALITIES;

  const pickRoot = (quality: ChordQuality): number => {
    const roots = chordRootRange(clef, difficulty, chordWidth(quality));
    return roots.min + Math.floor(Math.random() * (roots.max - roots.min + 1));
  };

  const pickChord = () => {
    const quality = available[Math.floor(Math.random() * available.length)];
    const root = pickRoot(quality);
    return buildChord(root, quality);
  };

  let chord = pickChord();

  // Evitar repetir exactamente el acorde anterior cuando se pueda (reintento único).
  if (options.avoidPitches && sameSet(chord.pitches, options.avoidPitches)) {
    chord = pickChord();
  }

  return {
    id: crypto.randomUUID(),
    expectedPitches: chord.pitches,
    clef,
    label: chord.label,
    playback: 'simultaneous',
  };
}

export function createExercise(
  difficulty: DifficultyOption,
  options: CreateExerciseOptions,
): FlashcardExercise {
  if (options.exerciseKind === 'chords') {
    return createChordExercise(difficulty, options);
  }

  const clef = resolveClef(options.clefMode);
  const range = resolveRange(clef, difficulty);
  const count = Math.min(Math.max(options.notesPerExercise, MIN_NOTES), MAX_NOTES);

  let pitches = pickSequencePitches(range, count);

  // Evitar repetir exactamente la secuencia anterior (en orden) cuando se pueda.
  if (
    options.avoidPitches &&
    sameSequence(pitches, options.avoidPitches) &&
    range.max - range.min + 1 > 1
  ) {
    pitches = pickSequencePitches(range, count);
  }

  return {
    id: crypto.randomUUID(),
    expectedPitches: pitches,
    clef,
    playback: 'sequence',
  };
}
