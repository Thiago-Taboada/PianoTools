import type { NoteEvent } from '../music/types';

export type Duration = 'w' | 'h' | 'q' | '8' | '16';

/** Una figura: notas a la vez (acorde) o silencio si `pitches` está vacío. */
export interface ScoreEvent {
  pitches: number[];
  duration: Duration;
  dotted: boolean;
  /** Ligada a la siguiente (misma nota partida por la barra o por la figura). */
  tie: boolean;
  /** Inicio en semicorcheas desde el principio de la pieza. */
  start: number;
  /** Trozo ligado que continúa una nota anterior (no es un ataque nuevo). */
  continued: boolean;
}

export interface ScoreMeasure {
  treble: ScoreEvent[];
  bass: ScoreEvent[];
}

export interface Score {
  /** Tempo en negras por minuto. */
  bpm: number;
  numerator: number;
  denominator: number;
  measures: ScoreMeasure[];
}

/** Do4 (60) y por encima a la clave de sol; lo más grave a la de fa. */
export const SPLIT_PITCH = 60;

/**
 * Qué notas van en clave de sol (mano derecha). Si vienen en DOS pistas
 * (archivo con mano derecha e izquierda), la primera es sol y la segunda fa;
 * si no, se parte por altura en Do4. Lo comparten la partitura y el piano roll.
 */
export function trebleTest(notes: NoteEvent[]): (note: NoteEvent) => boolean {
  const tracks = [...new Set(notes.map((note) => note.track))].sort((a, b) => a - b);
  return tracks.length === 2
    ? (note) => note.track === tracks[0]
    : (note) => note.pitch >= SPLIT_PITCH;
}

// Figuras en semicorcheas, de mayor a menor (reparto voraz).
const PIECES: ReadonlyArray<[number, Duration, boolean]> = [
  [16, 'w', false],
  [12, 'h', true],
  [8, 'h', false],
  [6, 'q', true],
  [4, 'q', false],
  [3, '8', true],
  [2, '8', false],
  [1, '16', false],
];

interface Segment {
  start: number; // en semicorcheas
  length: number;
  pitches: number[];
}

/** Rellena `length` semicorcheas desde `start` con figuras; las de una nota van ligadas. */
function toEvents(start: number, length: number, pitches: number[], continued: boolean): ScoreEvent[] {
  const events: ScoreEvent[] = [];
  let left = length;
  let at = start;
  for (const [ticks, duration, dotted] of PIECES) {
    while (left >= ticks) {
      events.push({
        pitches,
        duration,
        dotted,
        tie: pitches.length > 0,
        start: at,
        continued: continued || at > start,
      });
      left -= ticks;
      at += ticks;
    }
  }
  // La última figura no se liga con lo que venga después.
  if (events.length > 0) {
    events[events.length - 1].tie = false;
  }
  return events;
}

/** Notas de un pentagrama ya en semicorcheas → segmentos sin huecos (silencios incluidos). */
function segmentsFor(notes: { start: number; end: number; pitch: number }[], total: number): Segment[] {
  const onsets = [...new Set(notes.map((note) => note.start))].sort((a, b) => a - b);
  const segments: Segment[] = [];
  let cursor = 0;
  onsets.forEach((onset, index) => {
    const chord = notes.filter((note) => note.start === onset);
    const next = onsets[index + 1] ?? total;
    // Un acorde dura hasta la nota más larga, pero nunca pisa el siguiente.
    const end = Math.min(next, Math.max(...chord.map((note) => note.end)));
    if (onset > cursor) {
      segments.push({ start: cursor, length: onset - cursor, pitches: [] });
    }
    segments.push({
      start: onset,
      length: end - onset,
      pitches: [...new Set(chord.map((note) => note.pitch))].sort((a, b) => a - b),
    });
    cursor = end;
  });
  if (cursor < total) {
    segments.push({ start: cursor, length: total - cursor, pitches: [] });
  }
  return segments;
}

/** Duración de un compás en segundos. */
export function measureSeconds(score: Pick<Score, 'bpm' | 'numerator' | 'denominator'>): number {
  return ((score.numerator * 4) / score.denominator) * (60 / score.bpm);
}

/** Segundos de una semicorchea (la unidad de `ScoreEvent.start`). */
export function secondsPerTick(score: Pick<Score, 'bpm'>): number {
  return 60 / score.bpm / 4;
}

/** Inicios (en semicorcheas, ordenados) de las notas que se atacan: lo que hay que tocar. */
export function onsetTicks(score: Score): number[] {
  const ticks = new Set<number>();
  for (const measure of score.measures) {
    for (const event of [...measure.treble, ...measure.bass]) {
      if (event.pitches.length > 0 && !event.continued) {
        ticks.add(event.start);
      }
    }
  }
  return [...ticks].sort((a, b) => a - b);
}

/**
 * Pasa notas (en segundos) a partitura de piano: rejilla de semicorchea,
 * figuras repartidas de forma voraz y ligadas al cruzar la barra; cada nota
 * va en sol o en fa según `trebleTest`.
 * shortcut: un solo tempo, sin tresillos, voces ni ajustes de cuantización; añadirlos en el Editor.
 */
export function quantize(
  notes: NoteEvent[],
  options: { bpm: number; numerator: number; denominator: number },
): Score {
  const sixteenth = secondsPerTick(options);
  const measureTicks = (options.numerator * 16) / options.denominator;
  const isTreble = trebleTest(notes);
  const ticked = notes.map((note) => {
    const start = Math.round(note.start / sixteenth);
    return {
      pitch: note.pitch,
      treble: isTreble(note),
      start,
      end: Math.max(start + 1, Math.round((note.start + note.duration) / sixteenth)),
    };
  });
  const lastEnd = Math.max(0, ...ticked.map((note) => note.end));
  const measureCount = Math.max(1, Math.ceil(lastEnd / measureTicks));
  const total = measureCount * measureTicks;

  const measures: ScoreMeasure[] = Array.from({ length: measureCount }, () => ({
    treble: [],
    bass: [],
  }));

  for (const staff of ['treble', 'bass'] as const) {
    const own = ticked.filter((note) => note.treble === (staff === 'treble'));
    for (const segment of segmentsFor(own, total)) {
      // Partir el segmento en cada barra; los trozos con nota quedan ligados.
      let start = segment.start;
      const end = segment.start + segment.length;
      while (start < end) {
        const index = Math.floor(start / measureTicks);
        const piece = Math.min(end, (index + 1) * measureTicks) - start;
        const events = toEvents(start, piece, segment.pitches, start > segment.start);
        if (start + piece < end && events.length > 0 && segment.pitches.length > 0) {
          events[events.length - 1].tie = true;
        }
        measures[index][staff].push(...events);
        start += piece;
      }
    }
  }

  return { bpm: options.bpm, numerator: options.numerator, denominator: options.denominator, measures };
}
