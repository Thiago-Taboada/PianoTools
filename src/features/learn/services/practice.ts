import { midiToNoteName, midiToSolfege, pitchClass } from '../../../core/music/pitch';
import type { PracticeStep } from '../types';

/** Una pregunta de práctica: lo que hay que tocar (o nombrar) y cómo se pide. */
export interface Question {
  /** Notas objetivo: una para `play`/`name`, varias para acorde y arpegio. */
  pitches: number[];
  /** Texto de la pregunta cuando no se dibuja (p. ej. «Re (D)» o «Fa mayor»). */
  label: string;
}

/** «Re (D)»: nombre en solfeo y, entre paréntesis, la letra; sin octava. */
export function noteLabel(pitch: number): string {
  const strip = (name: string) => name.replace(/-?\d+$/, '');
  return `${strip(midiToSolfege(pitch))} (${strip(midiToNoteName(pitch))})`;
}

/** Siguiente pregunta al azar, distinta de la anterior cuando hay donde elegir. */
export function nextQuestion(step: PracticeStep, previous: Question | null): Question {
  const all: Question[] =
    'items' in step
      ? step.items.map((item) => ({ pitches: item.pitches, label: item.label }))
      : step.pool.map((pitch) => ({
          pitches: [pitch],
          label: noteLabel(pitch),
        }));
  const same = (item: Question) =>
    previous !== null && item.pitches.join() === previous.pitches.join();
  const candidates = all.length > 1 ? all.filter((item) => !same(item)) : all;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/** Opciones de nombre (hasta 4, incluida la correcta, en orden Do→Si). */
export function nameChoices(step: PracticeStep, question: Question): number[] {
  if (step.task !== 'name') {
    return [];
  }
  const answer = pitchClass(question.pitches[0]);
  const others = [...new Set(step.pool.map(pitchClass))].filter((pc) => pc !== answer);
  const picked = others.sort(() => Math.random() - 0.5).slice(0, 3);
  return [answer, ...picked].sort((a, b) => a - b);
}

/** ¿La nota tocada es la pedida? (con `anyOctave`, vale cualquier octava). */
export function isRightNote(step: PracticeStep, question: Question, played: number): boolean {
  const target = question.pitches[0];
  return step.task === 'play' && step.anyOctave
    ? pitchClass(played) === pitchClass(target)
    : played === target;
}
