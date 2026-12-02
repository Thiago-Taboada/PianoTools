import type { useRecorder } from '../hooks/useRecorder';
import styles from './RecorderControls.module.css';

type Recorder = ReturnType<typeof useRecorder>;

interface RecorderControlsProps {
  recorder: Recorder;
  /** Vuelve a abrir la vista previa de la grabación terminada. */
  onShowRecording: () => void;
}

function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Botones de grabación: grabar → (cuenta atrás) → detener → ver la grabación. */
export function RecorderControls({ recorder, onShowRecording }: RecorderControlsProps) {
  const { phase, notes, elapsed, recording, record, stop } = recorder;

  return (
    <div className={styles.controls} role="group" aria-label="Grabación">
      {phase === 'idle' || phase === 'done' ? (
        <button type="button" className={styles.record} onClick={record}>
          <span className={styles.dot} aria-hidden="true" />
          {phase === 'done' ? 'Grabar otra' : 'Grabar'}
        </button>
      ) : (
        <button type="button" className={styles.ghost} onClick={stop}>
          {phase === 'countIn' ? 'Cancelar' : 'Detener'}
        </button>
      )}

      {phase === 'recording' ? (
        <span className={styles.status} role="status">
          <span className={`${styles.dot} ${styles.live}`} aria-hidden="true" />
          {formatTime(elapsed)} · {notes.length} notas
        </span>
      ) : null}

      {phase === 'done' ? (
        recording ? (
          <button type="button" className={styles.primary} onClick={onShowRecording}>
            Ver grabación
          </button>
        ) : (
          <span className={styles.status} role="status">
            No se grabó ninguna nota
          </span>
        )
      ) : null}
    </div>
  );
}
