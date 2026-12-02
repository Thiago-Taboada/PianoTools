import { useEffect, useMemo, useRef } from 'react';
import { ScoreSheet } from '../../../components/ScoreSheet/ScoreSheet';
import { downloadRecordingMidi, type Recording } from '../../../core/music/recording';
import { quantize } from '../../../core/notation/quantize';
import styles from './RecordingPreview.module.css';

interface RecordingPreviewProps {
  recording: Recording;
  onEdit: () => void;
  onDiscard: () => void;
  onClose: () => void;
}

/** Modal tras grabar: primera línea de la partitura y Editar / Descargar / Descartar. */
export function RecordingPreview({ recording, onEdit, onDiscard, onClose }: RecordingPreviewProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const score = useMemo(() => quantize(recording.notes, recording), [recording]);

  useEffect(() => {
    // Sin close() en el cleanup: en StrictMode su evento `close` llegaría tarde y
    // cerraría el modal recién abierto. Al desmontar, el <dialog> sale del DOM igual.
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const measures = score.measures.length;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="recording-preview-title"
      onClose={onClose}
    >
      <header className={styles.header}>
        <h2 id="recording-preview-title" className={styles.title}>
          Tu grabación
        </h2>
        <p className={styles.meta}>
          {recording.notes.length} notas · {measures} {measures === 1 ? 'compás' : 'compases'} ·{' '}
          {recording.numerator}/{recording.denominator} · ♩ = {Math.round(recording.bpm)}
        </p>
      </header>
      <div className={styles.paper}>
        <ScoreSheet score={score} maxLines={1} />
      </div>
      <p className={styles.note}>
        Vista previa de la primera línea, ajustada a semicorcheas. En el Editor
        la ves entera.
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={onEdit}>
          Editar partitura
        </button>
        <button type="button" className={styles.ghost} onClick={() => downloadRecordingMidi(recording)}>
          Descargar MIDI
        </button>
        <button type="button" className={styles.ghost} onClick={onDiscard}>
          Descartar
        </button>
        <button type="button" className={styles.close} onClick={onClose}>
          Cerrar
        </button>
      </div>
    </dialog>
  );
}
