import type { Clef } from '../../core/music/types';

/** Paso de explicación: texto, y opcionalmente un pentagrama, teclas marcadas y notas para escuchar. */
export interface ExplainStep {
  kind: 'explain';
  title: string;
  text: string[];
  /** Notas dibujadas en el pentagrama (en orden, de izquierda a derecha). */
  staff?: { clef: Clef; pitches: number[] };
  /** Teclas que se marcan en el teclado de abajo. */
  keys?: number[];
  /** Notas que suenan, una tras otra, al pulsar «Escuchar». */
  listen?: number[];
}

interface PracticeBase {
  kind: 'practice';
  title: string;
  instructions: string;
  clef?: Clef;
  /** Dibuja la pregunta en el pentagrama (si no, se pide por su nombre). */
  showStaff?: boolean;
  /** Aciertos necesarios para superar el paso. */
  goal: number;
}

/** Tocar una nota sacada al azar de `pool` (con `anyOctave`, vale en cualquier octava). */
export interface PlayNoteStep extends PracticeBase {
  task: 'play';
  pool: number[];
  anyOctave?: boolean;
}

/** Ver una nota de `pool` y elegir su nombre entre varias opciones. */
export interface NameNoteStep extends PracticeBase {
  task: 'name';
  pool: number[];
}

/** Tocar un grupo de notas: a la vez (`chord`) o una tras otra en orden (`arpeggio`). */
export interface PatternStep extends PracticeBase {
  task: 'chord' | 'arpeggio';
  items: { label: string; pitches: number[] }[];
}

export type PracticeStep = PlayNoteStep | NameNoteStep | PatternStep;
export type LessonStep = ExplainStep | PracticeStep;

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  steps: LessonStep[];
  /** Reto: solo se hace en «Ponme a prueba» (sin explicaciones ni ayudas). */
  testOnly?: boolean;
}

/** Sección de Aprender: un camino ordenado de lecciones o un grupo de retos. */
export interface LessonGroup {
  id: string;
  title: string;
  summary: string;
  lessons: Lesson[];
}

/**
 * Guiado: se marcan en el teclado las teclas (y dedos) a tocar; no puntúa.
 * Ponme a prueba: sin ayudas; se guarda el mejor porcentaje de aciertos.
 */
export type LearnMode = 'guided' | 'test';

/** Progreso guardado en el navegador, por lección. */
export interface LessonProgress {
  /** Completada al menos una vez en modo guiado. */
  guided?: boolean;
  /** Mejor porcentaje de aciertos en «Ponme a prueba». */
  best?: number;
}
