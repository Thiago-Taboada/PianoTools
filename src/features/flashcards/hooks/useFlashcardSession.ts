import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { matchPitch, matchPitchSet } from '../../../core/evaluation/NoteMatcher';
import type { NormalizedMidiNote } from '../../../core/midi/types';
import {
  createExercise,
  DEFAULT_CHORD_QUALITIES,
  DEFAULT_NOTES_PER_EXERCISE,
  DEFAULT_SESSION_LENGTH,
  getDifficulty,
  MAX_NOTES,
  MIN_NOTES,
} from '../services/exerciseGenerator';
import type {
  ChordQuality,
  ClefMode,
  DifficultyId,
  ExerciseKind,
  ExerciseResult,
  FlashcardExercise,
  SessionSummary,
} from '../types';

export type SessionPhase = 'idle' | 'waiting' | 'feedback' | 'summary';

const FEEDBACK_MS = 900;
// En el resumen, una nota MIDI empieza otra sesión; se ignoran las que llegan
// justo al terminar (notas de cola de la última respuesta) para no borrar el
// resumen antes de leerlo.
const SUMMARY_RESTART_GRACE_MS = 1500;

export function useFlashcardSession() {
  const [difficultyId, setDifficultyId] = useState<DifficultyId>('central');
  const [sessionLength, setSessionLength] = useState(DEFAULT_SESSION_LENGTH);
  const [clefMode, setClefMode] = useState<ClefMode>('treble');
  const [notesPerExercise, setNotesPerExerciseState] = useState(
    DEFAULT_NOTES_PER_EXERCISE,
  );
  const [practiceMode, setPracticeModeState] = useState(false);
  // Si el modo práctica estuvo activo en algún momento de la sesión (para el
  // aviso de digitación del resumen).
  const [practiceUsed, setPracticeUsed] = useState(false);
  // «Repetir fallos»: tarjetas fijas a repasar en orden; `null` = sesión normal.
  const [replay, setReplay] = useState<FlashcardExercise[] | null>(null);
  // `true`: un fallo no termina la tarjeta; se repite hasta acertar (cuenta como
  // incorrecta igualmente). `false`: el primer fallo pasa a la siguiente.
  const [retryUntilCorrect, setRetryUntilCorrect] = useState(true);
  const [exerciseKind, setExerciseKind] = useState<ExerciseKind>('notes');
  const [chordQualities, setChordQualities] = useState<ChordQuality[]>(
    DEFAULT_CHORD_QUALITIES,
  );
  const [phase, setPhase] = useState<SessionPhase>('idle');
  const [exercise, setExercise] = useState<FlashcardExercise | null>(null);
  const [results, setResults] = useState<ExerciseResult[]>([]);
  const [lastResult, setLastResult] = useState<ExerciseResult | null>(null);
  // Índice de progreso de la secuencia (nota esperada actual). Se expone a la
  // UI/teclado para redibujar el resaltado de la nota en curso.
  const [seqIndex, setSeqIndex] = useState(0);
  // Último intento fallido mientras se reintenta la misma tarjeta (con
  // `retryUntilCorrect`); `null` si no hay fallo pendiente de corregir.
  const [missedPitches, setMissedPitches] = useState<number[] | null>(null);
  // Hubo al menos un fallo en la tarjeta actual (no se borra al acertar la
  // siguiente nota de la secuencia, a diferencia de `missedPitches`).
  const [hadMiss, setHadMiss] = useState(false);

  const startedAtRef = useRef(0);
  const summaryAtRef = useRef(0);
  const timeoutRef = useRef(0);
  const phaseRef = useRef<SessionPhase>('idle');
  const exerciseRef = useRef<FlashcardExercise | null>(null);
  const resultsRef = useRef<ExerciseResult[]>([]);
  const answeredRef = useRef(false);
  const pressedSetRef = useRef<Set<number>>(new Set());
  // Ruta de secuencia: posición actual y teclas sostenidas.
  const seqIndexRef = useRef(0);
  const heldSetRef = useRef<Set<number>>(new Set());
  // Compartido por ambas rutas: hubo algún fallo y qué se tocó de verdad
  // (secuencia: todos los intentos en orden; acorde: el primer conjunto fallido).
  const hadErrorRef = useRef(false);
  const playedRef = useRef<number[]>([]);

  // Reinicia el estado de progreso compartido por ambas rutas (simultánea y
  // secuencia) al arrancar un ejercicio nuevo.
  const resetProgress = () => {
    answeredRef.current = false;
    pressedSetRef.current = new Set();
    seqIndexRef.current = 0;
    heldSetRef.current = new Set();
    hadErrorRef.current = false;
    playedRef.current = [];
    setSeqIndex(0);
    setMissedPitches(null);
    setHadMiss(false);
  };

  const clearAdvanceTimer = () => {
    window.clearTimeout(timeoutRef.current);
  };

  phaseRef.current = phase;
  exerciseRef.current = exercise;
  resultsRef.current = results;

  useEffect(() => () => clearAdvanceTimer(), []);

  const difficulty = useMemo(() => getDifficulty(difficultyId), [difficultyId]);

  const setNotesPerExercise = useCallback((value: number) => {
    setNotesPerExerciseState(
      Math.min(MAX_NOTES, Math.max(MIN_NOTES, Math.round(value) || MIN_NOTES)),
    );
  }, []);

  const setPracticeMode = useCallback((value: boolean) => {
    setPracticeModeState(value);
    if (value && phaseRef.current !== 'idle' && phaseRef.current !== 'summary') {
      setPracticeUsed(true);
    }
  }, []);

  const beginSession = useCallback((first: FlashcardExercise, cards: FlashcardExercise[] | null) => {
    clearAdvanceTimer();
    resetProgress();
    setReplay(cards);
    setPracticeUsed(practiceMode);
    setResults([]);
    resultsRef.current = [];
    setLastResult(null);
    setExercise(first);
    setPhase('waiting');
    startedAtRef.current = performance.now();
  }, [practiceMode]);

  const startSession = useCallback(() => {
    beginSession(
      createExercise(difficulty, { clefMode, notesPerExercise, exerciseKind, chordQualities }),
      null,
    );
  }, [beginSession, difficulty, clefMode, notesPerExercise, exerciseKind, chordQualities]);

  /** Otra sesión solo con las tarjetas que no salieron a la primera. */
  const repeatMisses = useCallback(() => {
    const cards = resultsRef.current
      .filter((item) => item.result !== 'correct')
      .map((item) => item.exercise);
    if (cards.length > 0) {
      beginSession(cards[0], cards);
    }
  }, [beginSession]);

  const sessionTotal = replay?.length ?? sessionLength;

  const resetSession = useCallback(() => {
    clearAdvanceTimer();
    resetProgress();
    setResults([]);
    resultsRef.current = [];
    setLastResult(null);
    setExercise(null);
    setPhase('idle');
  }, []);

  // Registra el resultado del ejercicio recién terminado, pasa a `feedback` y
  // programa el avance al siguiente ejercicio / resumen. Compartido por la ruta
  // simultánea (acordes) y la de secuencia (notas).
  const commitResult = useCallback(
    (previous: FlashcardExercise, result: ExerciseResult) => {
      answeredRef.current = true;

      const nextResults = [...resultsRef.current, result];
      resultsRef.current = nextResults;
      setResults(nextResults);
      setLastResult(result);
      setPhase('feedback');

      timeoutRef.current = window.setTimeout(() => {
        if (nextResults.length >= sessionTotal) {
          summaryAtRef.current = performance.now();
          setPhase('summary');
          setExercise(null);
          return;
        }

        const nextExercise =
          replay?.[nextResults.length] ??
          createExercise(difficulty, {
            clefMode,
            notesPerExercise,
            exerciseKind,
            chordQualities,
            avoidPitches: previous.expectedPitches,
          });
        resetProgress();
        setLastResult(null);
        setExercise(nextExercise);
        setPhase('waiting');
        startedAtRef.current = performance.now();
      }, FEEDBACK_MS);
    },
    [difficulty, sessionTotal, replay, clefMode, notesPerExercise, exerciseKind, chordQualities],
  );

  const handleMidiEvent = useCallback(
    (event: NormalizedMidiNote | null) => {
      if (!event) {
        return;
      }

      if (
        phaseRef.current === 'summary' &&
        event.type === 'note-on' &&
        performance.now() - summaryAtRef.current >= SUMMARY_RESTART_GRACE_MS
      ) {
        startSession();
        return;
      }

      if (phaseRef.current !== 'waiting' || answeredRef.current) {
        return;
      }

      const current = exerciseRef.current;
      if (!current) {
        return;
      }

      if (current.playback === 'sequence') {
        // Ruta de secuencia (modo Notas): evaluación en orden, nota a nota.
        // Cada note-on es un intento contra la nota esperada actual. Una tecla
        // mantenida no dispara intentos repetidos; hay que soltarla y volver a
        // pulsarla (necesario para secuencias con notas repetidas, p. ej.
        // Do, Do, Re).
        if (event.type === 'note-off') {
          heldSetRef.current.delete(event.pitch);
          return;
        }

        if (event.type !== 'note-on') {
          return;
        }

        if (heldSetRef.current.has(event.pitch)) {
          return;
        }
        heldSetRef.current.add(event.pitch);

        playedRef.current.push(event.pitch);
        const expectedPitch = current.expectedPitches[seqIndexRef.current];
        if (matchPitch(expectedPitch, event.pitch) === 'incorrect') {
          hadErrorRef.current = true;
          setHadMiss(true);
          if (!retryUntilCorrect) {
            commitResult(current, {
              exercise: current,
              playedPitches: [...playedRef.current],
              result: 'incorrect',
              responseMs: performance.now() - startedAtRef.current,
              hadError: true,
            });
            return;
          }
          // Reintento: NO se avanza; se repite la misma nota y se muestra el fallo.
          setMissedPitches([event.pitch]);
          return;
        }

        // Acierto: avanzar a la siguiente nota de la secuencia.
        setMissedPitches(null);
        seqIndexRef.current += 1;
        setSeqIndex(seqIndexRef.current);

        if (seqIndexRef.current < current.expectedPitches.length) {
          return;
        }

        // Última nota acertada: 'correct' si no hubo fallos; si los hubo (con
        // reintento), 'corrected'.
        const result: ExerciseResult = {
          exercise: current,
          playedPitches: [...playedRef.current],
          result: hadErrorRef.current ? 'corrected' : 'correct',
          responseMs: performance.now() - startedAtRef.current,
          hadError: hadErrorRef.current,
        };
        commitResult(current, result);
        return;
      }

      // Ruta simultánea (acordes): se acumulan note-on hasta completar el
      // conjunto y se evalúa con matchPitchSet.
      // Liberar una nota antes de completar el conjunto permite corregir.
      if (event.type === 'note-off') {
        pressedSetRef.current.delete(event.pitch);
        return;
      }

      if (event.type !== 'note-on') {
        return;
      }

      // Una nota mantenida (ya presente) no cuenta como varias respuestas.
      if (pressedSetRef.current.has(event.pitch)) {
        return;
      }
      pressedSetRef.current.add(event.pitch);

      if (pressedSetRef.current.size < current.expectedPitches.length) {
        return;
      }

      const playedPitches = [...pressedSetRef.current].sort((a, b) => a - b);
      const matchResult = matchPitchSet(current.expectedPitches, playedPitches);

      if (matchResult === 'incorrect') {
        if (!hadErrorRef.current) {
          playedRef.current = playedPitches;
        }
        hadErrorRef.current = true;
        setHadMiss(true);
        if (retryUntilCorrect) {
          // Reintento: se espera a que suelte y vuelva a formar el acorde (los
          // note-off ya vacían `pressedSetRef`).
          setMissedPitches(playedPitches);
          return;
        }
      }

      const result: ExerciseResult = {
        exercise: current,
        playedPitches: hadErrorRef.current ? playedRef.current : playedPitches,
        result: matchResult === 'incorrect' ? 'incorrect' : hadErrorRef.current ? 'corrected' : 'correct',
        responseMs: performance.now() - startedAtRef.current,
        hadError: hadErrorRef.current,
      };
      commitResult(current, result);
    },
    [commitResult, startSession, retryUntilCorrect],
  );

  const summary: SessionSummary | null = useMemo(() => {
    if (phase !== 'summary' || results.length === 0) {
      return null;
    }

    const count = (result: ExerciseResult['result']) =>
      results.filter((item) => item.result === result).length;
    const correct = count('correct');
    const averageResponseMs =
      results.reduce((sum, item) => sum + item.responseMs, 0) / results.length;

    return {
      total: results.length,
      correct,
      corrected: count('corrected'),
      failed: count('incorrect'),
      accuracy: Math.round((correct / results.length) * 100),
      averageResponseMs,
      toughest: toughestCards(results),
      practiceUsed,
      results,
    };
  }, [phase, results, practiceUsed]);

  return {
    difficulty,
    difficultyId,
    setDifficultyId,
    sessionLength,
    setSessionLength,
    sessionTotal,
    clefMode,
    setClefMode,
    notesPerExercise,
    setNotesPerExercise,
    practiceMode,
    setPracticeMode,
    retryUntilCorrect,
    setRetryUntilCorrect,
    exerciseKind,
    setExerciseKind,
    chordQualities,
    setChordQualities,
    phase,
    exercise,
    seqIndex,
    missedPitches,
    hadMiss,
    lastResult,
    results,
    summary,
    startSession,
    repeatMisses,
    resetSession,
    handleMidiEvent,
  };
}

/** Las tarjetas que más veces no salieron a la primera (máx. 3, al menos 1 fallo). */
function toughestCards(results: ExerciseResult[]): SessionSummary['toughest'] {
  const tally = new Map<string, { exercise: FlashcardExercise; misses: number }>();
  for (const item of results) {
    if (item.result === 'correct') continue;
    const key = item.exercise.label ?? item.exercise.expectedPitches.join(',');
    const entry = tally.get(key) ?? { exercise: item.exercise, misses: 0 };
    entry.misses += 1;
    tally.set(key, entry);
  }
  return [...tally.values()].sort((a, b) => b.misses - a.misses).slice(0, 3);
}
