import { useEffect, useId, useState } from 'react';
import { midiToNoteName, midiToSolfege } from '../../../core/music/pitch';
import { chordQualities as chordQualityOptions } from '../../../core/music/chords';
import {
  DIFFICULTIES,
  getDifficulty,
  MAX_NOTES,
  playableRange,
  MIN_NOTES,
} from '../services/exerciseGenerator';
import { ClefSelector } from '../../../components/ClefSelector/ClefSelector';
import { LedToggle } from '../../../components/LedToggle/LedToggle';
import { RotarySelector } from '../../../components/RotarySelector/RotarySelector';
import { Segmented } from '../../../components/Segmented/Segmented';
import type { ChordQuality, DifficultyId, ExerciseKind } from '../types';
import type { useFlashcardSession } from '../hooks/useFlashcardSession';
import { useStaffZoom } from '../hooks/useStaffZoom';
import { SessionSummary } from './SessionSummary';
import { StaffNote } from './StaffNote';
import styles from './FlashcardView.module.css';

type Session = ReturnType<typeof useFlashcardSession>;

const SESSION_LENGTHS = ['5', '10', '15', '20', '25', '30'] as const;
const NOTE_COUNTS = Array.from({ length: MAX_NOTES - MIN_NOTES + 1 }, (_, index) =>
  String(MIN_NOTES + index),
);

// Con el foco en un control, Enter/Espacio/Escape son suyos (pulsar el botón,
// abrir el desplegable...); el atajo global solo actúa fuera de ellos.
const INTERACTIVE_SELECTOR =
  'button, input, select, textarea, summary, a, [role="listbox"], [role="option"]';

interface FlashcardViewProps {
  session: Session;
}

type StatusTone = 'ok' | 'warn' | 'bad' | 'neutral';

/** Línea de estado del LCD: una frase con su tono (piloto verde, ámbar, rojo o apagado). */
function describeStatus({
  phase,
  exercise,
  seqIndex,
  missedPitches,
  lastResult,
  retryUntilCorrect,
}: Session): { tone: StatusTone; text: string } | null {
  if (lastResult) {
    const shown = describeExercise(lastResult.exercise);
    if (lastResult.result === 'correct') {
      return { tone: 'ok', text: `Correcto · ${shown}` };
    }
    if (lastResult.result === 'corrected') {
      return { tone: 'warn', text: `Corregido · era ${shown}` };
    }
    return {
      tone: 'bad',
      text: `Incorrecto · era ${shown} · tocaste ${formatPitches(lastResult.playedPitches, ', ')}`,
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
  // Tramo real que puede sonar con la clave elegida (en «Ambas», las dos), y en
  // acordes desde la raíz más grave a la nota más aguda.
  const selectedRange = playableRange(selectedDifficulty, clefMode, exerciseKind, chordQualities);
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

  // Interruptor de Modo práctica: en la tira y también en la barra de sesión
  // (ayuda a mitad de sesión).
  const practiceSwitch = (
    <label className={styles.switch} title="Resalta las teclas y la digitación sugerida">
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
  );
  const rangeText = `${midiToSolfege(selectedRange.min)}–${midiToSolfege(selectedRange.max)}`;

  const toggleChordQuality = (id: ChordQuality) => {
    setChordQualities(
      chordQualities.includes(id)
        ? chordQualities.filter((quality) => quality !== id)
        : [...chordQualities, id],
    );
  };

  return (
    <div className={styles.layout}>
      <aside className={busy ? `${styles.sidebar} ${styles.sidebarSession}` : styles.sidebar}>
        {busy ? (
          // Durante la sesión los ajustes se pliegan a una línea de solo lectura:
          // el alto que liberan es para la pantalla con el pentagrama.
          <div className={styles.sessionBar}>
            <dl className={styles.settings}>
              <div>
                <dt>Rango</dt>
                <dd>
                  {selectedDifficulty.short} · {rangeText}
                </dd>
              </div>
              <div>
                <dt>Modo</dt>
                <dd>
                  {isChords
                    ? 'Acordes'
                    : notesPerExercise > 1
                      ? `${notesPerExercise} notas seguidas`
                      : 'Notas'}
                </dd>
              </div>
              <div>
                <dt>Clave</dt>
                <dd>{clefMode === 'treble' ? 'Clave de sol' : clefMode === 'bass' ? 'Clave de fa' : 'Sol y fa'}</dd>
              </div>
            </dl>
            {practiceSwitch}
            <button
              className={styles.ghost}
              type="button"
              aria-keyshortcuts="Escape"
              onClick={resetSession}
            >
              Cancelar
              <kbd className={styles.kbd}>Esc</kbd>
            </button>
          </div>
        ) : (
          <>
        <div className={styles.strip}>
          <RotarySelector<DifficultyId>
            label="Rango"
            value={difficultyId}
            disabled={busy}
            onChange={setDifficultyId}
            options={DIFFICULTIES.map((item) => ({
              value: item.id,
              label: item.short,
              title: item.label,
            }))}
            detail={rangeText}
          />
          <Segmented<ExerciseKind>
            label="Modo de ejercicio"
            value={exerciseKind}
            disabled={busy}
            onChange={setExerciseKind}
            options={[
              { value: 'notes', label: 'Notas', title: 'Notas sueltas o en secuencia' },
              { value: 'chords', label: 'Acordes', title: 'Acordes con nombre, todas las notas a la vez' },
            ]}
          />
          <ClefSelector value={clefMode} disabled={busy} onChange={setClefMode} />
          {practiceSwitch}
          <div className={styles.actions}>
            {/* Lo secundario, junto a la acción principal (no en una fila aparte). */}
            <button
              type="button"
              className={styles.moreToggle}
              aria-label="Más ajustes"
              title="Más ajustes"
              aria-expanded={moreOpen}
              aria-controls={morePanelId}
              onClick={() => setMoreOpen((open) => !open)}
            >
              {/* Deslizadores de mesa: icono compacto para que la fila quepa a 1024px. */}
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="4" y1="6" x2="20" y2="6" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="18" x2="20" y2="18" />
                <circle cx="9" cy="6" r="2.2" fill="var(--panel)" />
                <circle cx="15" cy="12" r="2.2" fill="var(--panel)" />
                <circle cx="7" cy="18" r="2.2" fill="var(--panel)" />
              </svg>
            </button>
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
            ) : null}
          </div>
        </div>
        {moreOpen ? (
          <div id={morePanelId} className={styles.more}>
            {isChords ? (
              <fieldset className={styles.group} disabled={busy}>
                <legend className={styles.label}>Calidades de acorde</legend>
                <div className={styles.qualityList}>
                  {chordQualityOptions().map((option) => (
                    <LedToggle
                      key={option.id}
                      label={option.short}
                      title={option.label}
                      disabled={busy}
                      checked={chordQualities.includes(option.id)}
                      onChange={() => toggleChordQuality(option.id)}
                    />
                  ))}
                </div>
                <span className={styles.caption}>
                  Si no marcas ninguna se usan mayor y menor.
                </span>
              </fieldset>
            ) : (
              <Segmented<string>
                label="Notas en la secuencia"
                mono
                value={String(notesPerExercise)}
                disabled={busy}
                onChange={(value) => setNotesPerExercise(Number(value))}
                options={NOTE_COUNTS.map((value) => ({
                  value,
                  label: value,
                  title: 'Con más de una, se tocan en orden, una tras otra.',
                }))}
              />
            )}
            <Segmented<'retry' | 'next'>
              label="Al fallar"
              value={retryUntilCorrect ? 'retry' : 'next'}
              disabled={busy}
              onChange={(value) => setRetryUntilCorrect(value === 'retry')}
              options={[
                {
                  value: 'retry',
                  label: 'Repetir',
                  title: 'Repetir hasta acertar (el fallo cuenta como incorrecto)',
                },
                { value: 'next', label: 'Pasar', title: 'Pasar a la siguiente tarjeta' },
              ]}
            />
            <Segmented<string>
              label="Ejercicios por sesión"
              mono
              value={String(sessionLength)}
              disabled={busy}
              onChange={(value) => setSessionLength(Number(value))}
              options={SESSION_LENGTHS.map((value) => ({ value, label: value }))}
            />
          </div>
        ) : null}
          </>
        )}
      </aside>

      <section className={styles.stage}>
        {phase === 'summary' && summary ? (
          <SessionSummary summary={summary} onRepeatMisses={session.repeatMisses} />
        ) : (
          <div className={styles.paper}>
            {busy ? (
              <p className={styles.counter}>
                Ejercicio {exerciseNumber} / {session.sessionTotal}
              </p>
            ) : null}
            {exercise ? (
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
            ) : null}
            {exercise ? (
              // El nombre (acorde o notas) es la respuesta: oculto al primer
              // intento, visible en modo práctica, tras un fallo o al contestar.
              // Oculto guarda su hueco para que el pentagrama no salte.
              <p
                className={`${styles.chordLabel} ${
                  practiceMode || session.hadMiss || session.lastResult ? '' : styles.concealed
                }`}
              >
                {describeExercise(exercise)}
              </p>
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
                  {exerciseKind === 'chords'
                    ? 'Pulsa Empezar (o Enter) para ver un acorde en el pentagrama. Toca todas sus notas a la vez en el teclado MIDI o con A–K en el ordenador.'
                    : 'Pulsa Empezar (o Enter) para ver una o varias notas en el pentagrama. Tócalas en el teclado MIDI o usa A–K en el ordenador.'}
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
