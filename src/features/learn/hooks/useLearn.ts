import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { NormalizedMidiNote } from '../../../core/midi/types';
import { pitchClass, suggestFingerings } from '../../../core/music/pitch';
import {
  isRightNote,
  nameChoices,
  nextQuestion,
  noteLabel,
  type Question,
} from '../services/practice';
import type { LearnMode, Lesson, LessonProgress, LessonStep, PracticeStep } from '../types';

const STORAGE_KEY = 'piano-trainer:learn-progress';
const NEXT_QUESTION_MS = 700;
const DEMO_NOTE_MS = 600;

interface Feedback {
  ok: boolean;
  text: string;
}

interface State {
  lesson: Lesson | null;
  mode: LearnMode;
  /** Pasos de la lección en este modo (en «Ponme a prueba», solo las prácticas). */
  steps: LessonStep[];
  stepIndex: number;
  finished: boolean;
  question: Question | null;
  choices: number[];
  /** Aciertos y fallos del paso actual y de toda la lección. */
  correct: number;
  mistakes: number;
  totalCorrect: number;
  totalMistakes: number;
  feedback: Feedback | null;
  /** Acierto a la espera de pasar a la siguiente pregunta. */
  waitingNext: boolean;
  /** Notas pulsadas ahora (acordes) y nota del arpegio que toca. */
  held: number[];
  arpIndex: number;
  /** Nota que suena en la demostración «Escuchar». */
  demoIndex: number | null;
}

type Action =
  | { type: 'open'; lesson: Lesson; mode: LearnMode }
  | { type: 'close' }
  | { type: 'goto'; index: number }
  | { type: 'midi'; event: NormalizedMidiNote }
  | { type: 'name'; pitchClass: number }
  | { type: 'nextQuestion' }
  | { type: 'demo'; index: number | null };

const INITIAL: State = {
  lesson: null,
  mode: 'guided',
  steps: [],
  stepIndex: 0,
  finished: false,
  question: null,
  choices: [],
  correct: 0,
  mistakes: 0,
  totalCorrect: 0,
  totalMistakes: 0,
  feedback: null,
  waitingNext: false,
  held: [],
  arpIndex: 0,
  demoIndex: null,
};

function practiceOf(state: State): PracticeStep | null {
  const step = state.steps[state.stepIndex];
  return step?.kind === 'practice' ? step : null;
}

function withQuestion(state: State, step: PracticeStep): State {
  const question = nextQuestion(step, state.question);
  return {
    ...state,
    question,
    choices: nameChoices(step, question),
    feedback: null,
    waitingNext: false,
    held: [],
    arpIndex: 0,
  };
}

function enterStep(state: State, index: number): State {
  if (index >= state.steps.length) {
    return { ...state, finished: true, question: null, demoIndex: null };
  }
  const entered: State = {
    ...state,
    stepIndex: Math.max(0, index),
    correct: 0,
    mistakes: 0,
    question: null,
    choices: [],
    feedback: null,
    waitingNext: false,
    held: [],
    arpIndex: 0,
    demoIndex: null,
  };
  const step = practiceOf(entered);
  return step ? withQuestion(entered, step) : entered;
}

function right(state: State, step: PracticeStep): State {
  const correct = state.correct + 1;
  return {
    ...state,
    correct,
    totalCorrect: state.totalCorrect + 1,
    feedback: {
      ok: true,
      text: correct >= step.goal ? '¡Superado!' : '¡Bien!',
    },
    waitingNext: correct < step.goal,
    held: [],
    arpIndex: 0,
  };
}

function wrong(state: State, text: string): State {
  return {
    ...state,
    mistakes: state.mistakes + 1,
    totalMistakes: state.totalMistakes + 1,
    feedback: { ok: false, text },
    held: [],
    arpIndex: 0,
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'open': {
      const mode = action.lesson.testOnly ? 'test' : action.mode;
      const steps =
        mode === 'test'
          ? action.lesson.steps.filter((step) => step.kind === 'practice')
          : action.lesson.steps;
      return enterStep({ ...INITIAL, lesson: action.lesson, mode, steps }, 0);
    }
    case 'close':
      return INITIAL;
    case 'goto':
      return enterStep(state, action.index);
    case 'nextQuestion': {
      const step = practiceOf(state);
      return step && state.waitingNext ? withQuestion(state, step) : state;
    }
    case 'demo':
      return { ...state, demoIndex: action.index };
    case 'name': {
      const step = practiceOf(state);
      if (!step || !state.question || state.waitingNext || state.correct >= step.goal) {
        return state;
      }
      return action.pitchClass === pitchClass(state.question.pitches[0])
        ? right(state, step)
        : wrong(state, 'No es esa. Mira bien la línea o el espacio y prueba otra vez.');
    }
    case 'midi': {
      const step = practiceOf(state);
      const { question } = state;
      const { event } = action;
      if (
        !step ||
        !question ||
        state.waitingNext ||
        state.correct >= step.goal ||
        step.task === 'name'
      ) {
        return state;
      }
      if (event.type === 'note-off') {
        return {
          ...state,
          held: state.held.filter((pitch) => pitch !== event.pitch),
        };
      }
      const played = event.pitch;
      if (step.task === 'play') {
        return isRightNote(step, question, played)
          ? right(state, step)
          : wrong(state, `Eso fue ${noteLabel(played)}. Prueba otra vez.`);
      }
      if (step.task === 'arpeggio') {
        if (played !== question.pitches[state.arpIndex]) {
          return wrong(
            state,
            `Eso fue ${noteLabel(played)}. Empieza otra vez desde la primera nota.`,
          );
        }
        const arpIndex = state.arpIndex + 1;
        return arpIndex === question.pitches.length
          ? right(state, step)
          : { ...state, arpIndex, feedback: null };
      }
      // Acorde: vale cuando están pulsadas todas sus notas y ninguna de más.
      if (!question.pitches.includes(played)) {
        return wrong(
          state,
          `${noteLabel(played)} no está en ${question.label}. Suelta y prueba otra vez.`,
        );
      }
      const held = [...new Set([...state.held, played])];
      return question.pitches.every((pitch) => held.includes(pitch))
        ? right(state, step)
        : { ...state, held, feedback: null };
    }
  }
}

function loadProgress(): Record<string, LessonProgress> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, LessonProgress>;
  } catch {
    return {};
  }
}

/**
 * Estado de «Aprender»: lección abierta, paso, preguntas y evaluación (MIDI o
 * A–K), demostraciones y progreso guardado en `localStorage`. Vive en `App`
 * (dispatcher MIDI común); `active` = la pestaña está a la vista, para no
 * contestar preguntas tocando en otra pestaña.
 */
export function useLearn(play: (pitches: number[], seconds: number) => void, active: boolean) {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const [progress, setProgress] = useState(loadProgress);
  const activeRef = useRef(active);
  const demoTimersRef = useRef<number[]>([]);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const stopDemo = useCallback(() => {
    demoTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    demoTimersRef.current = [];
  }, []);

  const handleMidiEvent = useCallback((event: NormalizedMidiNote | null) => {
    if (event && activeRef.current) {
      dispatch({ type: 'midi', event });
    }
  }, []);

  const open = useCallback(
    (lesson: Lesson, mode: LearnMode) => dispatch({ type: 'open', lesson, mode }),
    [],
  );
  const close = useCallback(() => {
    stopDemo();
    dispatch({ type: 'close' });
  }, [stopDemo]);
  const answerName = useCallback((pc: number) => dispatch({ type: 'name', pitchClass: pc }), []);

  /** Toca las notas de la explicación una tras otra, marcando cada una. */
  const listen = useCallback(
    (pitches: number[]) => {
      stopDemo();
      demoTimersRef.current = [
        ...pitches.map((pitch, index) =>
          window.setTimeout(() => {
            play([pitch], (DEMO_NOTE_MS / 1000) * 0.9);
            dispatch({ type: 'demo', index });
          }, index * DEMO_NOTE_MS),
        ),
        window.setTimeout(
          () => dispatch({ type: 'demo', index: null }),
          pitches.length * DEMO_NOTE_MS,
        ),
      ];
    },
    [play, stopDemo],
  );

  // Tras un acierto, la siguiente pregunta llega sola.
  useEffect(() => {
    if (!state.waitingNext) {
      return;
    }
    const timer = window.setTimeout(() => dispatch({ type: 'nextQuestion' }), NEXT_QUESTION_MS);
    return () => window.clearTimeout(timer);
  }, [state.waitingNext]);

  useEffect(() => stopDemo, [stopDemo]);

  const score =
    state.totalCorrect + state.totalMistakes > 0
      ? Math.round((state.totalCorrect / (state.totalCorrect + state.totalMistakes)) * 100)
      : 100;

  /** Cambia de paso; pasar del último termina la lección y guarda el progreso. */
  const goTo = (index: number) => {
    stopDemo();
    const { lesson, mode, steps } = state;
    if (lesson && index >= steps.length) {
      const old = progress[lesson.id] ?? {};
      const next = {
        ...progress,
        // Guiado: completada. Ponme a prueba: el mejor porcentaje.
        [lesson.id]:
          mode === 'test'
            ? { ...old, best: Math.max(old.best ?? 0, score) }
            : { ...old, guided: true },
      };
      setProgress(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Sin almacenamiento (modo privado): el progreso vale solo para esta visita.
      }
    }
    dispatch({ type: 'goto', index });
  };

  const step = state.steps[state.stepIndex] ?? null;
  const practice = step?.kind === 'practice' ? step : null;
  const passed = practice !== null && state.correct >= practice.goal;

  // Teclas a marcar abajo: lo que explica la lección, la nota de la
  // demostración y, en modo guiado, lo que hay que tocar ahora.
  let targets: number[] = [];
  if (step?.kind === 'explain') {
    targets =
      state.demoIndex !== null && step.listen ? [step.listen[state.demoIndex]] : (step.keys ?? []);
  } else if (practice && state.question && state.mode === 'guided' && !passed) {
    targets =
      practice.task === 'arpeggio'
        ? [state.question.pitches[state.arpIndex]]
        : state.question.pitches;
  }
  const fingerings =
    practice && state.question && state.mode === 'guided'
      ? suggestFingerings(state.question.pitches, practice.clef)
      : undefined;

  return {
    ...state,
    step,
    passed,
    score,
    progress,
    targets,
    fingerings,
    open,
    close,
    goTo,
    answerName,
    listen,
    handleMidiEvent,
  };
}
