import { midiToNoteName, midiToSolfege } from '../../../core/music/pitch';
import type { FlashcardExercise, SessionSummary as SessionSummaryData } from '../types';
import styles from './SessionSummary.module.css';

// Mismo formato de nota que la línea de estado del LCD.
const formatPitch = (pitch: number) =>
  `${midiToSolfege(pitch)} (${midiToNoteName(pitch)})`;

const describeCard = (exercise: FlashcardExercise) =>
  exercise.label ??
  exercise.expectedPitches
    .map(formatPitch)
    .join(exercise.expectedPitches.length > 1 ? ' → ' : ' + ');

const seconds = new Intl.NumberFormat('es', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

interface SessionSummaryProps {
  summary: SessionSummaryData;
  onRepeatMisses: () => void;
}

export function SessionSummary({ summary, onRepeatMisses }: SessionSummaryProps) {
  const misses = summary.corrected + summary.failed;
  return (
    <div className={styles.panel}>
      <div className={styles.stats}>
        <div className={styles.stat}>
          <span>A la primera</span>
          <strong>{summary.accuracy}%</strong>
        </div>
        <div className={styles.stat}>
          <span>Corregidas</span>
          <strong>{summary.corrected}</strong>
        </div>
        <div className={styles.stat}>
          <span>Falladas</span>
          <strong>{summary.failed}</strong>
        </div>
        <div className={styles.stat}>
          <span>Tiempo medio</span>
          <strong>{seconds.format(summary.averageResponseMs / 1000)} s</strong>
        </div>
      </div>

      <div className={styles.next}>
        {misses > 0 ? (
          <button type="button" className={styles.repeat} onClick={onRepeatMisses}>
            Repetir fallos ({misses})
          </button>
        ) : null}
        <p className={styles.restart}>
          Toca cualquier nota o pulsa <kbd>Enter</kbd> para otra sesión.
        </p>
      </div>

      {summary.toughest.length > 0 ? (
        <div className={styles.toughest}>
          <span>Te costaron</span>
          <ul>
            {summary.toughest.map((item) => (
              <li key={item.exercise.id}>
                {describeCard(item.exercise)}
                {item.misses > 1 ? <em> ×{item.misses}</em> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <ol className={styles.list}>
        {summary.results.map((item, index) => (
          <li key={item.exercise.id}>
            <span>
              {index + 1}. {describeCard(item.exercise)}
            </span>
            {item.result === 'correct' ? (
              <span className={styles.ok}>Correcto</span>
            ) : (
              <span className={item.result === 'corrected' ? styles.warn : styles.bad}>
                {item.result === 'corrected' ? 'Corregido' : 'Incorrecto'} · tocaste{' '}
                {item.playedPitches.map(formatPitch).join(', ')}
              </span>
            )}
          </li>
        ))}
      </ol>
      {summary.practiceUsed ? (
        <p className={styles.note}>
          La digitación del modo práctica es una sugerencia aproximada: mano
          derecha en clave de sol y mano izquierda en clave de fa.
        </p>
      ) : null}
    </div>
  );
}
