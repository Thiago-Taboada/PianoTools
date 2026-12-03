import type { Clef } from '../../core/music/types';
import type { ChordQuality } from '../../core/music/chords';

/**
 * Tipo de ejercicio de flashcards. `'notes'` mantiene el comportamiento actual
 * (notas sueltas o varias simultáneas). `'chords'` genera acordes con nombre.
 */
export type ExerciseKind = 'notes' | 'chords';

export type { ChordQuality };

/** Qué teclas entran: la zona junto al Do central o toda la clave. */
export type DifficultyId = 'central' | 'full';

export interface NoteRange {
  min: number;
  max: number;
}

export interface DifficultyOption {
  id: DifficultyId;
  label: string;
  /** Etiqueta corta para el selector de la tira de ajustes. */
  short: string;
  /** Rango por clave: la misma dificultad se adapta a sol o a fa. */
  ranges: Record<Clef, NoteRange>;
}

// Selección de clave de la sesión. Es un ajuste aparte de `DifficultyOption`
// porque la clave es ortogonal a la dificultad y tiene rangos propios.
export type { ClefMode } from '../../core/music/types';

export interface FlashcardExercise {
  id: string;
  expectedPitches: number[];
  clef: Clef;
  /**
   * Modo de reproducción del ejercicio:
   * - `'sequence'`: las notas se tocan UNA TRAS OTRA en orden (melodía). Es el
   *   modo del `ExerciseKind` `'notes'` (con N==1 es una secuencia de una nota,
   *   indistinguible del comportamiento clásico de nota suelta).
   * - `'simultaneous'`: las notas se tocan a la vez (acorde apilado). Es el modo
   *   del `ExerciseKind` `'chords'`.
   */
  playback: 'sequence' | 'simultaneous';
  /** Nombre del acorde en modo `'chords'`; `undefined` en modo `'notes'`. */
  label?: string;
}

export interface ExerciseResult {
  exercise: FlashcardExercise;
  playedPitches: number[];
  /**
   * `'correct'` = a la primera; `'corrected'` = acertada tras fallar (con
   * reintento); `'incorrect'` = fallada sin reintento.
   */
  result: 'correct' | 'corrected' | 'incorrect';
  responseMs: number;
  /** `true` si hubo al menos un intento incorrecto (`corrected` o `incorrect`). */
  hadError: boolean;
}

export interface SessionSummary {
  total: number;
  /** A la primera. */
  correct: number;
  corrected: number;
  failed: number;
  /** % a la primera. */
  accuracy: number;
  averageResponseMs: number;
  /** Tarjetas que más costaron (no salieron a la primera), de más a menos. */
  toughest: { exercise: FlashcardExercise; misses: number }[];
  /** El modo práctica estuvo activo en algún momento de la sesión. */
  practiceUsed: boolean;
  results: ExerciseResult[];
}
