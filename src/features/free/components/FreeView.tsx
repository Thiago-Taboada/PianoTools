import { useState, type CSSProperties } from 'react';
import { midiToNoteName } from '../../../core/music/pitch';
import type { Recording } from '../../../core/music/recording';
import type { ClefMode } from '../../../core/music/types';
import { Select } from '../../../components/Select/Select';
import { Metronome } from '../../../components/Metronome/Metronome';
import { useMetronome } from '../../../hooks/useMetronome';
import { NOTE_LIFETIME_MS, type FreeNote } from '../hooks/useFreeModeNotes';
import { useRecorder } from '../hooks/useRecorder';
import { RecorderControls } from './RecorderControls';
import { RecordingPreview } from './RecordingPreview';
import { FreeNoteGlyph } from './FreeNoteGlyph';
import { FreeStaff } from './FreeStaff';
import styles from './FreeView.module.css';

interface FreeViewProps {
  /** Notas activas (una ficha por pulsación), provistas por `useFreeModeNotes`. */
  notes: FreeNote[];
  /** Abre la grabación en el Editor. */
  onEdit: (recording: Recording) => void;
}

// Tipo auxiliar para pasar la duración del fade y el desplazamiento horizontal
// como variables CSS sin `any`. `--offset-x` es el translateX (px) del glyph.
type NoteStyle = CSSProperties & { '--fade-ms': string; '--offset-x': string };

// Desplazamiento horizontal (px, en unidades base del SVG) entre notas
// consecutivas. Puramente presentacional: el modo libre no tiene ritmo.
const SLOT_WIDTH = 56;

/**
 * Modo libre: pentagrama vacío centrado sobre el que cada tecla tocada se DIBUJA
 * como nota real (VexFlow) en su línea/espacio correcto, con su nombre pequeño
 * debajo. Cada nota persiste ~`NOTE_LIFETIME_MS` y se desvanece con fade (CSS),
 * coexistiendo varias. No contiene lógica musical: reutiliza `pitch.ts`.
 */
export function FreeView({ notes, onEdit }: FreeViewProps) {
  const [clefMode, setClefMode] = useState<ClefMode>('treble');
  // Vive aquí (no dentro de Metronome) porque la grabación usa su tempo y compás.
  const metronome = useMetronome();
  const recorder = useRecorder(metronome);
  const busy = recorder.phase === 'countIn' || recorder.phase === 'recording';
  // La vista previa se abre sola con cada grabación nueva; al cerrarla se recuerda cuál.
  const [closedPreview, setClosedPreview] = useState<Recording | null>(null);
  const { recording } = recorder;

  return (
    <section className={styles.stage}>
      <div className={styles.toolbar}>
        <label className={styles.label}>
          Clave
          <Select<ClefMode>
            value={clefMode}
            onChange={setClefMode}
            options={[
              { value: 'treble', label: 'Clave de sol' },
              { value: 'bass', label: 'Clave de fa' },
              { value: 'both', label: 'Ambas' },
            ]}
          />
        </label>
        <Metronome metronome={metronome} locked={busy} />
        <RecorderControls recorder={recorder} onShowRecording={() => setClosedPreview(null)} />
      </div>
      <div
        className={`${styles.paper} ${clefMode === 'both' ? styles.grandStaff : ''}`}
      >
        <FreeStaff clefMode={clefMode} />
        {recorder.phase === 'countIn' ? (
          <p className={styles.countdown} aria-live="assertive">
            {recorder.countdown}
          </p>
        ) : null}
        <div className={styles.overlay} aria-live="polite">
          {notes.length === 0 ? (
            <p className={styles.hint}>
              Toca una tecla MIDI o A–K para ver las notas.
            </p>
          ) : (
            <div className={styles.glyphLayer}>
              {notes.map((note) => {
                const noteStyle: NoteStyle = {
                  '--fade-ms': `${NOTE_LIFETIME_MS}ms`,
                  '--offset-x': `${note.slot * SLOT_WIDTH}px`,
                };
                return (
                  <div
                    key={note.id}
                    className={styles.glyphWrap}
                    style={noteStyle}
                  >
                    <FreeNoteGlyph pitch={note.pitch} clefMode={clefMode} />
                    <span className={styles.noteName}>
                      {midiToNoteName(note.pitch)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {recording && recording !== closedPreview ? (
        <RecordingPreview
          recording={recording}
          onEdit={() => onEdit(recording)}
          onDiscard={recorder.discard}
          onClose={() => setClosedPreview(recording)}
        />
      ) : null}
    </section>
  );
}
