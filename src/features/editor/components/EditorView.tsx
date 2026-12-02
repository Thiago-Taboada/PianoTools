import { useMemo, useRef, useState } from 'react';
import { ScoreSheet } from '../../../components/ScoreSheet/ScoreSheet';
import {
  downloadRecordingMidi,
  recordingFromMidiFile,
  type Recording,
} from '../../../core/music/recording';
import { quantize } from '../../../core/notation/quantize';
import styles from './EditorView.module.css';

interface EditorViewProps {
  recording: Recording | null;
  /** Sustituye lo que se edita (al abrir un archivo). */
  onOpen: (recording: Recording) => void;
}

/**
 * Editor de partituras. Hoy muestra entera la grabación del modo libre o un
 * MIDI abierto aquí, cuantizados, y permite descargarlos; las herramientas de
 * edición llegan en el siguiente paso.
 */
export function EditorView({ recording, onOpen }: EditorViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const score = useMemo(
    () => (recording ? quantize(recording.notes, recording) : null),
    [recording],
  );

  const openFile = async (file: File) => {
    try {
      onOpen(await recordingFromMidiFile(file));
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo abrir el archivo.');
    }
  };

  return (
    <section className={styles.stage}>
      <div className={styles.toolbar}>
        <div>
          <h2 className={styles.title}>{recording ? recording.title : 'Editor de partituras'}</h2>
          {recording && score ? (
            <p className={styles.meta}>
              {recording.numerator}/{recording.denominator} · ♩ = {Math.round(recording.bpm)} ·{' '}
              {score.measures.length} compases
            </p>
          ) : null}
        </div>
        <div className={styles.actions}>
          {/* Sin grabación es la única acción: principal, como en Tocar. */}
          <button
            type="button"
            className={recording ? styles.ghost : styles.primary}
            onClick={() => inputRef.current?.click()}
          >
            Abrir archivo
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".mid,.midi,audio/midi"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                void openFile(file);
              }
              event.target.value = ''; // permite reabrir el mismo archivo
            }}
          />
          {recording ? (
            <button
              type="button"
              className={styles.ghost}
              onClick={() => downloadRecordingMidi(recording)}
            >
              Descargar MIDI
            </button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {score ? (
        <>
          <div className={styles.paper}>
            <ScoreSheet score={score} />
          </div>
          <p className={styles.note}>
            Próximamente: mover notas, cambiar duraciones, borrar, silencios y exportar a MusicXML.
          </p>
        </>
      ) : (
        <p className={styles.empty}>
          Abre un archivo MIDI (.mid) o graba algo en el Modo libre y pulsa «Editar partitura».
        </p>
      )}
    </section>
  );
}
