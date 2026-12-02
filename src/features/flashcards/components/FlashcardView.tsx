import { useEffect, useId, useState } from 'react';
import { midiToNoteName, midiToSolfege } from '../../../core/music/pitch';
import { chordQualities as chordQualityOptions } from '../../../core/music/chords';
import {
  DIFFICULTIES,
  getDifficulty,
  MAX_NOTES,
  MIN_NOTES,
} from '../services/exerciseGenerator';
import { Select } from '../../../components/Select/Select';
import type { ChordQuality, ClefMode, DifficultyId, ExerciseKind } from '../types';
import type { useFlashcardSession } from '../hooks/useFlashcardSession';
import { useStaffZoom } from '../hooks/useStaffZoom';
import { SessionSummary } from './SessionSummary';
import { StaffNote } from './StaffNote';
import styles from './FlashcardView.module.css';

type Session = ReturnType<typeof useFlashcardSession>;

const SESSION_LENGTHS = ['5', '10', '15', '20', '25', '30'] as const;

// Con el foco en un control, Enter/Espacio/Escape son suyos (pulsar el botón,
// abrir el desplegable...); el atajo global solo actúa fuera de ellos.
const INTERACTIVE_SELECTOR =
  'button, input, select, textarea, summary, a, [role="listbox"], [role="option"]';

interface FlashcardViewProps {
  session: Session;
}

type StatusTone = 'ok' | 'bad' | 'neutral';

/** Línea de estado del LCD: una frase con su tono (piloto verde, rojo o apagado). */
function describeStatus({
  phase,
  exercise,
  seqIndex,
  missedPitches,
  lastResult,
  retryUntilCorrect,
}: Session): { tone: StatusTone; text: string } | null {
  if (lastResult) {
    return lastResult.result === 'correct'
      ? { tone: 'ok', text: `Correcto · ${describeExercise(lastResult.exercise)}` }
      : {
          tone: 'bad',
          text: `Incorrecto · era ${describeExercise(lastResult.exercise)} · tocaste ${formatPitches(lastResult.playedPitches, ', ')}`,
        };
  }
  if (phase !== 'waiting' || !exercise) {
    return null;
  }
  if (missedPitches) {
    return {
      tone: 'bad',
      text: `Tocaste ${formatPitches(missedPitches, ', ')} · prueba otra vez`,
    };
  }
  const notes = exercise.expectedPitches.length;
  if (exercise.playback === 'simultaneous' && notes > 1) {
    return { tone: 'neutral', text: 'Toca el acorde' };
  }
  const prompt =
    notes > 1 ? `Nota ${seqIndex + 1} de ${notes}` : 'Toca la nota';
  return {
    tone: 'neutral',
    text: retryUntilCorrect ? prompt : `${prompt} · sin reintento`,
  };
}

function formatPitches(pitches: number[], separator = ' · '): string {
  return pitches
    .map((pitch) => `${midiToSolfege(pitch)} (${midiToNoteName(pitch)})`)
    .join(separator);
}

/** Texto de un ejercicio para el feedback: nombre del acorde o la secuencia. */
function describeExercise(exercise: {
  label?: string;
  expectedPitches: number[];
}): string {
  if (exercise.label) {
    return exercise.label;
  }
  // Secuencia (o nota única): notas EN ORDEN unidas por flechas.
  return formatPitches(
    exercise.expectedPitches,
    exercise.expectedPitches.length > 1 ? ' → ' : ' · ',
  );
}

export function FlashcardView({ session }: FlashcardViewProps) {
  const {
    difficultyId,
    setDifficultyId,
    sessionLength,
    setSessionLength,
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
    results,
    summary,
    startSession,
    resetSession,
  } = session;

  const busy = phase === 'waiting' || phase === 'feedback';
  const { zoom, zoomIn, zoomOut, canZoomIn, canZoomOut } = useStaffZoom();
  const selectedDifficulty = getDifficulty(difficultyId);
  const isChords = exerciseKind === 'chords';
  const canStart = phase === 'idle' || phase === 'summary';
  const status = describeStatus(session);
  const [moreOpen, setMoreOpen] = useState(false);
  const morePanelId = useId();
  const exerciseNumber = results.length + (phase === 'feedback' ? 0 : 1);

  // Cada respuesta nueva (acierto/fallo de tarjeta o fallo al reintentar) es un
  // objeto nuevo: cambia la key del destello y la animación vuelve a empezar.
  const answer = session.lastResult ?? session.missedPitches;
  const [flash, setFlash] = useState<{ answer: unknown; count: number }>({
    answer: null,
    count: 0,
  });
  if (answer !== flash.answer) {
    setFlash({ answer, count: answer ? flash.count + 1 : flash.count });
  }

  // Atajos para no soltar el teclado: Enter/Espacio empiezan, Escape cancela.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as Element | null;
      if (target?.closest(INTERACTIVE_SELECTOR)) {
        return;
      }
      if (canStart && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        startSession();
      } else if (!canStart && event.key === 'Escape') {
        event.preventDefault();
        resetSession();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canStart, startSession, resetSession]);

  const toggleChordQuality = (id: ChordQuality) => {
    setChordQualities(
      chordQualities.includes(id)
        ? chordQualities.filter((quality) => quality !== id)
        : [...chordQualities, id],
    );
  };

  return (
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <div className={styles.strip}>
          <label className={styles.label}>
            Dificultad
            <Select<DifficultyId>
              value={difficultyId}
              disabled={busy}
              onChange={setDifficultyId}
              options={DIFFICULTIES.map((item) => ({
                value: item.id,
                label: item.label,
              }))}
            />
          </label>
          <label className={styles.label}>
            Modo de ejercicio
            <Select<ExerciseKind>
              value={exerciseKind}
              disabled={busy}
              onChange={setExerciseKind}
              options={[
                { value: 'notes', label: 'Notas' },
                { value: 'chords', label: 'Acordes' },
              ]}
            />
          </label>
          <label className={styles.label}>
            Clave
            <Select<ClefMode>
              value={clefMode}
              disabled={busy}
              onChange={setClefMode}
              options={[
                { value: 'treble', label: 'Clave de sol' },
                { value: 'bass', label: 'Clave de fa' },
                { value: 'both', label: 'Ambas' },
              ]}
            />
          </label>
          <label
            className={styles.switch}
            title="Resalta las teclas y la digitación sugerida"
          >
            <input
              className={styles.switchInput}
              type="checkbox"
              aria-label="Modo práctica: resalta las teclas y la digitación sugerida"
              checked={practiceMode}
              onChange={(event) => setPracticeMode(event.target.checked)}
            />
            <span className={styles.switchTrack}>
              <span className={styles.switchThumb} />
            </span>
            <span className={styles.switchText}>Modo práctica</span>
          </label>
          <button
            type="button"
            className={styles.moreToggle}
            aria-expanded={moreOpen}
            aria-controls={morePanelId}
            onClick={() => setMoreOpen((open) => !open)}
          >
            Más ajustes
            <svg
              className={`${styles.chevron} ${moreOpen ? styles.chevronOpen : ''}`}
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          <div className={styles.actions}>
            {canStart ? (
              <button
                className={styles.primary}
                type="button"
                aria-keyshortcuts="Enter Space"
                onClick={startSession}
              >
                {phase === 'summary' ? 'Nueva sesión' : 'Empezar'}
                <kbd className={styles.kbd}>Enter</kbd>
              </button>
            ) : (
              <button
                className={styles.ghost}
                type="button"
                aria-keyshortcuts="Escape"
                onClick={resetSession}
              >
                Cancelar
                <kbd className={styles.kbd}>Esc</kbd>
              </button>
            )}
          </div>
        </div>
        <p className={styles.caption}>
          {selectedDifficulty.description}
          {clefMode !== 'treble'
            ? ' En clave de fa el rango lo decide la clave, no la dificultad.'
            : ''}
        </p>
        {moreOpen ? (
          <div id={morePanelId} className={styles.more}>
            {isChords ? (
              <fieldset className={styles.group}>
                <legend className={styles.label}>Calidades de acorde</legend>
                <div className={styles.qualityList}>
                  {chordQualityOptions().map((option) => (
                    <label key={option.id} className={styles.quality}>
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={chordQualities.includes(option.id)}
                        onChange={() => toggleChordQuality(option.id)}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
                <span className={styles.caption}>
                  Si no marcas ninguna se usan mayor y menor.
                </span>
              </fieldset>
            ) : (
              <label
                className={styles.label}
                title="Con más de una, se tocan en orden, una tras otra."
              >
                Notas en la secuencia: {notesPerExercise}
                <input
                  type="range"
                  min={MIN_NOTES}
                  max={MAX_NOTES}
                  step={1}
                  disabled={busy}
                  value={notesPerExercise}
                  onChange={(event) =>
                    setNotesPerExercise(Number(event.target.value))
                  }
                />
              </label>
            )}
            <label
              className={styles.label}
              title="Un fallo cuenta como incorrecto aunque luego aciertes."
            >
              Al fallar
              <Select<'retry' | 'next'>
                value={retryUntilCorrect ? 'retry' : 'next'}
                disabled={busy}
                onChange={(value) => setRetryUntilCorrect(value === 'retry')}
                options={[
                  { value: 'retry', label: 'Repetir hasta acertar' },
                  { value: 'next', label: 'Pasar a la siguiente' },
                ]}
              />
            </label>
            <label className={styles.label}>
              Ejercicios por sesión
              <Select<string>
                value={String(sessionLength)}
                disabled={busy}
                onChange={(value) => setSessionLength(Number(value))}
                options={SESSION_LENGTHS.map((value) => ({ value, label: value }))}
              />
            </label>
          </div>
        ) : null}
      </aside>

      <section className={styles.stage}>
        {phase === 'summary' && summary ? (
          <SessionSummary summary={summary} />
        ) : (
          <div className={styles.paper}>
            {busy ? (
              <p className={styles.counter}>
                Ejercicio {exerciseNumber} / {sessionLength}
              </p>
            ) : null}
            <div className={styles.zoomControls}>
              <button
                type="button"
                className={styles.zoomButton}
                aria-label="Reducir partitura"
                disabled={!canZoomOut}
                onClick={zoomOut}
              >
                −
              </button>
              <button
                type="button"
                className={styles.zoomButton}
                aria-label="Aumentar partitura"
                disabled={!canZoomIn}
                onClick={zoomIn}
              >
                +
              </button>
            </div>
            {exercise?.label ? (
              <p className={styles.chordLabel}>{exercise.label}</p>
            ) : null}
            <div className={styles.viewport}>
              {exercise ? (
                <StaffNote
                  pitches={exercise.expectedPitches}
                  clef={exercise.clef}
                  zoom={zoom}
                  playback={exercise.playback}
                  currentIndex={seqIndex}
                />
              ) : (
                <p className={styles.hint}>
                  Pulsa Empezar (o Enter) para ver una o varias notas en el pentagrama.
                  Tócalas en el teclado MIDI o usa A–K en el ordenador.
                </p>
              )}
            </div>
            <p className={styles.readout} role="status" aria-live="polite">
              {status ? (
                <>
                  <span className={`${styles.pilot} ${styles[status.tone]}`} aria-hidden="true" />
                  {status.text}
                </>
              ) : null}
            </p>
            {/* Destello de la pantalla al responder: el resultado se nota de reojo. */}
            {flash.count > 0 && status && status.tone !== 'neutral' ? (
              <span
                key={flash.count}
                className={`${styles.flash} ${styles[status.tone]}`}
                aria-hidden="true"
              />
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
