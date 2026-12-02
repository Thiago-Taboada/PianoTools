import { StaffNote } from '../../flashcards/components/StaffNote';
import type { useLearn } from '../hooks/useLearn';
import { LEARN_GROUPS } from '../lessons';
import { noteLabel } from '../services/practice';
import type { ExplainStep, Lesson, PracticeStep } from '../types';
import styles from './LearnView.module.css';

type Learn = ReturnType<typeof useLearn>;

interface LearnViewProps {
  learn: Learn;
}

const STAFF_ZOOM = 0.6;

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

function LessonList({ learn }: LearnViewProps) {
  return (
    <div className={styles.list}>
      {LEARN_GROUPS.map((group) => (
        <section key={group.id} className={styles.group} aria-labelledby={`group-${group.id}`}>
          <header className={styles.groupHeader}>
            <h2 id={`group-${group.id}`} className={styles.groupTitle}>
              {group.title}
            </h2>
            <p className={styles.muted}>{group.summary}</p>
          </header>
          <ol className={styles.cards}>
            {group.lessons.map((lesson, index) => {
              const progress = learn.progress[lesson.id];
              return (
                <li key={lesson.id} className={styles.card}>
                  <span className={styles.number} aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className={styles.cardBody}>
                    <h3 className={styles.cardTitle}>{lesson.title}</h3>
                    <p className={styles.muted}>{lesson.summary}</p>
                    <p className={styles.badges}>
                      {progress?.guided ? <span className={styles.badge}>✓ Guiado</span> : null}
                      {progress?.best !== undefined ? (
                        <span className={styles.badge}>Mejor: {progress.best} %</span>
                      ) : null}
                    </p>
                  </div>
                  <div className={styles.cardActions}>
                    {lesson.testOnly ? (
                      <button
                        type="button"
                        className={styles.primary}
                        onClick={() => learn.open(lesson, 'test')}
                      >
                        Empezar reto
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={styles.primary}
                          onClick={() => learn.open(lesson, 'guided')}
                        >
                          Guiado
                        </button>
                        <button
                          type="button"
                          className={styles.ghost}
                          onClick={() => learn.open(lesson, 'test')}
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
            zoom={STAFF_ZOOM}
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
          ? `Toca este acorde: ${question?.label ?? ''}`
          : 'Toca esta nota'
        : `Toca ${question?.label ?? ''}`;

  return (
    <>
      <h2 className={styles.stepTitle}>{step.title}</h2>
      <p className={styles.text}>{step.instructions}</p>
      <p className={styles.prompt}>{passed ? '¡Superado! Pulsa «Siguiente».' : prompt}</p>
      {question && step.showStaff && !passed ? (
        <div className={styles.paper}>
          <StaffNote
            pitches={question.pitches}
            clef={step.clef ?? 'treble'}
            zoom={STAFF_ZOOM}
            playback={step.task === 'arpeggio' ? 'sequence' : 'simultaneous'}
            currentIndex={learn.arpIndex}
          />
        </div>
      ) : null}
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
      <p
        className={`${styles.feedback} ${feedback ? (feedback.ok ? styles.ok : styles.bad) : ''}`}
        role="status"
        aria-live="polite"
      >
        {feedback?.text ??
          (step.task === 'name'
            ? ''
            : learn.mode === 'guided'
              ? 'Sigue las teclas marcadas abajo (MIDI o A–K).'
              : 'Usa tu teclado MIDI o las teclas A–K.')}
      </p>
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
            onClick={() => learn.open(next, next.testOnly ? 'test' : 'guided')}
          >
            Siguiente: {next.title}
          </button>
        ) : (
          <button type="button" className={styles.primary} onClick={learn.close}>
            Volver a las lecciones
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

  if (!lesson) {
    return (
      <section className={styles.stage}>
        <LessonList learn={learn} />
      </section>
    );
  }

  return (
    <section className={styles.stage}>
      <header className={styles.lessonHeader}>
        <button type="button" className={styles.back} onClick={learn.close}>
          ← Lecciones
        </button>
        <div>
          <h1 className={styles.lessonTitle}>{lesson.title}</h1>
          <p className={styles.muted}>
            {learn.mode === 'guided' ? 'Guiado' : 'Ponme a prueba'}
            {finished ? '' : ` · Paso ${stepIndex + 1} de ${steps.length}`}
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
            disabled={step?.kind === 'practice' && !passed}
            onClick={() => learn.goTo(stepIndex + 1)}
          >
            {stepIndex === steps.length - 1 ? 'Terminar' : 'Siguiente'}
          </button>
        </footer>
      )}
    </section>
  );
}
