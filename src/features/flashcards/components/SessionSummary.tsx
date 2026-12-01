import { midiToNoteName, midiToSolfege } from '../../../core/music/pitch';
import type { SessionSummary as SessionSummaryData } from '../types';
import styles from './SessionSummary.module.css';

// Mismo formato de nota que la línea de estado del LCD.
const formatPitch = (pitch: number) =>
  `${midiToNoteName(pitch)} / ${midiToSolfege(pitch)}`;

interface SessionSummaryProps {
  summary: SessionSummaryData;
}

export function SessionSummary({ summary }: SessionSummaryProps) {
  return (
    <div className={styles.panel}>
      <div className={styles.stats}>
        <div className={styles.stat}>
          <span>Precisión</span>
          <strong>{summary.accuracy}%</strong>
        </div>
        <div className={styles.stat}>
          <span>Aciertos</span>
          <strong>
            {summary.correct}/{summary.total}
          </strong>
        </div>
        <div className={styles.stat}>
          <span>Tiempo medio</span>
          <strong>{Math.round(summary.averageResponseMs)} ms</strong>
        </div>
      </div>
      <ol className={styles.list}>
        {summary.results.map((item, index) => (
          <li key={item.exercise.id}>
            <span>
              {index + 1}.{' '}
              {item.exercise.label ??
                item.exercise.expectedPitches
                  .map(formatPitch)
                  .join(
                    item.exercise.expectedPitches.length > 1 ? ' → ' : ' + ',
                  )}
            </span>
            <span className={item.result === 'correct' ? styles.ok : styles.bad}>
              {item.result === 'correct'
                ? 'Correcto'
                : `Incorrecto · tocaste ${item.playedPitches.map(formatPitch).join(', ')}`}
            </span>
          </li>
        ))}
      </ol>
      <p className={styles.note}>
        Toca cualquier nota o pulsa Enter para empezar otra sesión.
      </p>
      <p className={styles.note}>
        La digitación del modo práctica es una sugerencia aproximada: mano
        derecha en clave de sol y mano izquierda en clave de fa.
      </p>
    </div>
  );
}
