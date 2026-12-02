import { useEffect, useState } from 'react';
import { StaffNote } from '../../flashcards/components/StaffNote';
import type { useLearn } from '../hooks/useLearn';
import { LEARN_GROUPS } from '../lessons';
import { noteLabel } from '../services/practice';
import { isLessonDone, nextLesson } from '../services/progress';
import type { ExplainStep, Lesson, PracticeStep } from '../types';
import styles from './LearnView.module.css';

type Learn = ReturnType<typeof useLearn>;

interface LearnViewProps {
  learn: Learn;
}

/** La lección que sigue a `lesson` dentro de su grupo, si hay. */
function nextLessonOf(lesson: Lesson): Lesson | null {
  for (const group of LEARN_GROUPS) {
    const index = group.lessons.findIndex((item) => item.id === lesson.id);
    if (index >= 0) {
      return group.lessons[index + 1] ?? null;
    }
  }
  return null;
}

// Con el foco en un control, Enter es suyo; el atajo solo actúa fuera de ellos.
const INTERACTIVE_SELECTOR =
  'button, input, select, textarea, summary, a, [role="listbox"], [role="option"]';

function LessonList({ learn }: LearnViewProps) {
  const { open, progress } = learn;
  const next = nextLesson(LEARN_GROUPS, progress);
  const started = Object.keys(progress).length > 0;

  // Enter abre la siguiente lección sin soltar el teclado.
  useEffect(() => {
    if (!next) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.repeat) {
        return;
      }
      if ((event.target as Element | null)?.closest(INTERACTIVE_SELECTOR)) {
        return;
      }
      event.preventDefault();
      open(next, next.testOnly ? 'test' : 'guided');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [next, open]);

  return (
    <div className={styles.list}>
      {next ? (
        <section className={styles.next} aria-label="Siguiente lección">
          <span className={`${styles.led} ${styles.ledNext}`} aria-hidden="true" />
          <div className={styles.nextBody}>
            <h2 className={styles.nextTitle}>{next.title}</h2>
            <p className={styles.muted}>{next.summary}</p>
          </div>
          <button
            type="button"
            className={styles.primary}
            aria-keyshortcuts="Enter"
            onClick={() => open(next, next.testOnly ? 'test' : 'guided')}
          >
            {started ? 'Continuar' : 'Empezar'}
            <kbd className={styles.kbd}>Enter</kbd>
          </button>
        </section>
      ) : null}
      {LEARN_GROUPS.map((group) => (
        <section key={group.id} className={styles.group} aria-labelledby={`group-${group.id}`}>
          <header className={styles.groupHeader}>
            <h2 id={`group-${group.id}`} className={styles.groupTitle}>
              {group.title}
            </h2>
            <p className={styles.muted}>{group.summary}</p>
          </header>
          <ol className={styles.rows}>
            {group.lessons.map((lesson, index) => {
              const progress = learn.progress[lesson.id];
              const done = isLessonDone(lesson, progress);
              const isNext = lesson === next;
              return (
                <li key={lesson.id} className={`${styles.row} ${isNext ? styles.rowNext : ''}`}>
                  <span
                    className={`${styles.led} ${done ? styles.ledDone : isNext ? styles.ledNext : ''}`}
                    aria-hidden="true"
                  />
                  <span className={styles.number} aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className={styles.rowBody}>
                    <h3 className={styles.rowTitle}>
                      {lesson.title}
                      <span className={styles.srOnly}>
                        {done ? ' (hecha)' : isNext ? ' (siguiente)' : ''}
                      </span>
                    </h3>
                    <p className={styles.muted}>{lesson.summary}</p>
                  </div>
                  {progress?.best !== undefined ? (
                    <span className={styles.best}>Mejor {progress.best} %</span>
                  ) : null}
                  <div className={styles.rowActions}>
                    {lesson.testOnly ? (
                      <button
                        type="button"
                        className={styles.ghost}
                        onClick={() => open(lesson, 'test')}
                      >
                        Empezar reto
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={styles.ghost}
                          onClick={() => open(lesson, 'guided')}
                        >
                          Guiado
                        </button>
                        <button
                          type="button"
                          className={styles.ghost}
                          onClick={() => open(lesson, 'test')}
                        >
                          Ponme a prueba
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Explain({ step, learn }: { step: ExplainStep; learn: Learn }) {
  return (
    <>
      <h2 className={styles.stepTitle}>{step.title}</h2>
      {step.text.map((paragraph) => (
        <p key={paragraph} className={styles.text}>
          {paragraph}
        </p>
      ))}
      {step.staff ? (
        <div className={styles.paper}>
          <StaffNote
            pitches={step.staff.pitches}
            clef={step.staff.clef}
            zoom={1}
            playback={step.staff.pitches.length > 1 ? 'sequence' : 'simultaneous'}
            // -1 = ninguna marcada; al escuchar, se marca la que suena.
            currentIndex={
              learn.demoIndex !== null && step.listen?.join() === step.staff.pitches.join()
                ? learn.demoIndex
                : -1
            }
          />
        </div>
      ) : null}
      {step.listen ? (
        <button
          type="button"
          className={styles.ghost}
          onClick={() => learn.listen(step.listen ?? [])}
        >
          ▶ Escuchar
        </button>
      ) : null}
    </>
  );
}

function Practice({ step, learn }: { step: PracticeStep; learn: Learn }) {
  const { question, correct, passed, feedback } = learn;
  const prompt =
    step.task === 'name'
      ? '¿Cómo se llama esta nota?'
      : step.showStaff
        ? step.task === 'chord'
          ? 'Toca este acorde'
          : 'Toca esta nota'
        : 'Toca';
  // Cada respuesta es un objeto nuevo: cambia la key y el destello se repite.
  const [flash, setFlash] = useState<{ answer: unknown; count: number }>({
    answer: null,
    count: 0,
  });
  if (feedback !== flash.answer) {
    setFlash({ answer: feedback, count: feedback ? flash.count + 1 : flash.count });
  }
  const hint =
    step.task === 'name'
      ? ''
      : learn.mode === 'guided'
        ? 'Sigue las teclas marcadas abajo (MIDI o A–K).'
        : 'Usa tu teclado MIDI o las teclas A–K.';

  return (
    <>
      <h2 className={styles.stepTitle}>{step.title}</h2>
      <p className={styles.text}>{step.instructions}</p>
      {/* La pregunta, la nota y el resultado viven juntos en la pantalla: la
          vista no tiene que ir de un sitio a otro entre nota y nota. */}
      <div className={styles.paper}>
        <p className={styles.lcdPrompt}>{passed ? 'Superado' : prompt}</p>
        {step.task === 'chord' && step.showStaff && question && !passed ? (
          <p className={styles.lcdLabel}>{question.label}</p>
        ) : null}
        <div className={styles.viewport}>
          {passed ? (
            <p className={styles.lcdBig}>¡Superado! Pulsa Enter o «Siguiente».</p>
          ) : question && step.showStaff ? (
            <StaffNote
              pitches={question.pitches}
              clef={step.clef ?? 'treble'}
              zoom={1}
              playback={step.task === 'arpeggio' ? 'sequence' : 'simultaneous'}
              currentIndex={learn.arpIndex}
            />
          ) : question ? (
            <p className={styles.lcdBig}>{question.label}</p>
          ) : null}
        </div>
        <p
          className={`${styles.readout} ${feedback ? '' : styles.readoutHint}`}
          role="status"
          aria-live="polite"
        >
          {feedback ? (
            <span
              className={`${styles.pilot} ${feedback.ok ? styles.ok : styles.bad}`}
              aria-hidden="true"
            />
          ) : null}
          {feedback?.text ?? hint}
        </p>
        {flash.count > 0 && feedback ? (
          <span
            key={flash.count}
            className={`${styles.flash} ${feedback.ok ? styles.flashOk : styles.flashBad}`}
            aria-hidden="true"
          />
        ) : null}
      </div>
      {step.task === 'name' && !passed ? (
        <div className={styles.choices} role="group" aria-label="Nombre de la nota">
          {learn.choices.map((pc) => (
            <button
              key={pc}
              type="button"
              className={styles.choice}
              onClick={() => learn.answerName(pc)}
            >
              {noteLabel(60 + pc)}
            </button>
          ))}
        </div>
      ) : null}
      <div className={styles.meter}>
        <span className={styles.meterBar} aria-hidden="true">
          <span style={{ width: `${Math.min(100, (correct / step.goal) * 100)}%` }} />
        </span>
        <span>
          {Math.min(correct, step.goal)} / {step.goal} aciertos
        </span>
      </div>
    </>
  );
}

function Result({ learn }: LearnViewProps) {
  const lesson = learn.lesson!;
  const next = nextLessonOf(lesson);
  return (
    <div className={styles.result}>
      <h2 className={styles.stepTitle}>
        {lesson.testOnly ? 'Reto terminado' : 'Lección completada'}
      </h2>
      {learn.mode === 'test' ? (
        <p className={styles.score}>
          {learn.score} %{' '}
          <span className={styles.muted}>
            de aciertos ({learn.totalCorrect} bien, {learn.totalMistakes} fallos)
          </span>
        </p>
      ) : (
        <p className={styles.text}>
          Cuando te sientas seguro, prueba «Ponme a prueba»: sin teclas marcadas y con nota.
        </p>
      )}
      <div className={styles.nav}>
        <button
          type="button"
          className={styles.ghost}
          onClick={() => learn.open(lesson, learn.mode)}
        >
          Repetir
        </button>
        {learn.mode === 'guided' && !lesson.testOnly ? (
          <button type="button" className={styles.ghost} onClick={() => learn.open(lesson, 'test')}>
            Ponme a prueba
          </button>
        ) : null}
        {next ? (
          <button
            type="button"
            className={styles.primary}
            aria-keyshortcuts="Enter"
            onClick={() => learn.open(next, next.testOnly ? 'test' : 'guided')}
          >
            Siguiente: {next.title}
            <kbd className={styles.kbd}>Enter</kbd>
          </button>
        ) : (
          <button
            type="button"
            className={styles.primary}
            aria-keyshortcuts="Enter"
            onClick={learn.close}
          >
            Volver a las lecciones
            <kbd className={styles.kbd}>Enter</kbd>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Aprender: lista de grupos (camino del aprendiz, retos) y la lección abierta
 * paso a paso. Sin lógica musical: todo sale de `useLearn` y `lessons.ts`.
 */
export function LearnView({ learn }: LearnViewProps) {
  const { lesson, step, steps, stepIndex, finished, passed } = learn;
  const canAdvance = !(step?.kind === 'practice' && !passed);

  // Enter = la acción principal de la lección (Siguiente / Terminar, o en el
  // resultado la lección siguiente), para no soltar el teclado tras «¡Superado!».
  const { goTo, open, close } = learn;
  useEffect(() => {
    if (!lesson || (!finished && !canAdvance)) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.repeat) {
        return;
      }
      if ((event.target as Element | null)?.closest(INTERACTIVE_SELECTOR)) {
        return;
      }
      event.preventDefault();
      if (!finished) {
        goTo(stepIndex + 1);
        return;
      }
      const next = nextLessonOf(lesson);
      if (next) {
        open(next, next.testOnly ? 'test' : 'guided');
      } else {
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lesson, finished, canAdvance, stepIndex, goTo, open, close]);

  if (!lesson) {
    return (
      <section className={styles.stage}>
        <LessonList learn={learn} />
      </section>
    );
  }

  return (
    <section className={`${styles.stage} ${styles.lesson}`}>
      <header className={styles.lessonHeader}>
        <button type="button" className={styles.back} onClick={learn.close}>
          ← Lecciones
        </button>
        <div>
          <h1 className={styles.lessonTitle}>{lesson.title}</h1>
          <p className={styles.muted}>
            {learn.mode === 'guided' ? 'Guiado' : 'Ponme a prueba'}
            {finished || steps.length === 1 ? '' : ` · Paso ${stepIndex + 1} de ${steps.length}`}
          </p>
        </div>
        <ol className={styles.dots} aria-hidden="true">
          {steps.map((item, index) => (
            <li
              key={`${item.title}-${index}`}
              className={`${styles.dot} ${finished || index < stepIndex ? styles.dotDone : index === stepIndex ? styles.dotNow : ''}`}
            />
          ))}
        </ol>
      </header>

      <div className={styles.body}>
        {finished ? (
          <Result learn={learn} />
        ) : step?.kind === 'explain' ? (
          <Explain step={step} learn={learn} />
        ) : step?.kind === 'practice' ? (
          <Practice step={step} learn={learn} />
        ) : null}
      </div>

      {finished ? null : (
        <footer className={styles.nav}>
          <button
            type="button"
            className={styles.ghost}
            disabled={stepIndex === 0}
            onClick={() => learn.goTo(stepIndex - 1)}
          >
            Anterior
          </button>
          <button
            type="button"
            className={styles.primary}
            disabled={!canAdvance}
            aria-keyshortcuts="Enter"
            onClick={() => learn.goTo(stepIndex + 1)}
          >
            {stepIndex === steps.length - 1 ? 'Terminar' : 'Siguiente'}
            <kbd className={styles.kbd}>Enter</kbd>
          </button>
        </footer>
      )}
    </section>
  );
}
