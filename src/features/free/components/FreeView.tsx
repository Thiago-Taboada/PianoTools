import { useState, type CSSProperties } from 'react';
import { midiToSolfege } from '../../../core/music/pitch';
import type { Recording } from '../../../core/music/recording';
import type { ClefMode } from '../../../core/music/types';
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

// Claves con su glifo en Bravura (la fuente de notación que ya carga VexFlow):
// U+E050 clave de sol, U+E062 clave de fa (SMuFL). La tinta de cada glifo no
// está centrada en su línea base (medido: sol 1,1 em arriba y 0,7 em abajo; fa
// 0,3 em arriba y 0,65 em abajo), así que `shift` la baja/sube para centrarla.
const TREBLE_GLYPH = { char: '', shift: '0.2em' };
const BASS_GLYPH = { char: '', shift: '-0.175em' };
const CLEF_OPTIONS: {
  value: ClefMode;
  label: string;
  glyphs: { char: string; shift: string }[];
}[] = [
  { value: 'treble', label: 'Sol', glyphs: [TREBLE_GLYPH] },
  { value: 'bass', label: 'Fa', glyphs: [BASS_GLYPH] },
  { value: 'both', label: 'Ambas', glyphs: [TREBLE_GLYPH, BASS_GLYPH] },
];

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
        <div className={styles.clef} role="radiogroup" aria-label="Clave">
          Clave
          <span className={styles.clefOptions}>
            {CLEF_OPTIONS.map(({ value, label, glyphs }) => (
              <label key={value} className={styles.clefOption}>
                <input
                  type="radio"
                  name="free-clef"
                  value={value}
                  checked={clefMode === value}
                  onChange={() => setClefMode(value)}
                />
                <span className={glyphs.length > 1 ? `${styles.clefGlyph} ${styles.clefGlyphPair}` : styles.clefGlyph} aria-hidden="true">
                  {glyphs.map(({ char, shift }) => (
                    <span key={char} style={{ transform: `translateY(${shift})` }}>
                      {char}
                    </span>
                  ))}
                </span>
                <span className={styles.clefName}>{label}</span>
              </label>
            ))}
          </span>
        </div>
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
                      {midiToSolfege(note.pitch)}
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
