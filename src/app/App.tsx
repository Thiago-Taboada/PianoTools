import { useCallback, useEffect, useState } from 'react';
import type { NormalizedMidiNote } from '../core/midi/types';
import { suggestFingerings } from '../core/music/pitch';
import { IncomingNotes } from '../components/IncomingNotes/IncomingNotes';
import { MidiStatus } from '../components/MidiStatus/MidiStatus';
import { PianoKeyboard } from '../components/PianoKeyboard/PianoKeyboard';
import { FlashcardView } from '../features/flashcards/components/FlashcardView';
import { useFlashcardSession } from '../features/flashcards/hooks/useFlashcardSession';
import { EditorView } from '../features/editor/components/EditorView';
import { FreeView } from '../features/free/components/FreeView';
import { LearnView } from '../features/learn/components/LearnView';
import { useLearn } from '../features/learn/hooks/useLearn';
import type { Recording } from '../core/music/recording';
import { useFreeModeNotes } from '../features/free/hooks/useFreeModeNotes';
import { SongsView } from '../features/songs/components/SongsView';
import { useSongPlayer } from '../features/songs/hooks/useSongPlayer';
import { useMidiInput } from '../hooks/useMidiInput';
import { PIANO_SOUNDS, usePianoSound, type PianoSoundId } from '../hooks/usePianoSound';
import { LevelMeter } from '../components/LevelMeter/LevelMeter';
import { Select } from '../components/Select/Select';
import styles from './App.module.css';

// 'songs': cargar una pieza y tocarla (hoy MIDI en piano roll; más adelante
// también como partitura: misma pieza, dos vistas).
type AppMode = 'learn' | 'flashcards' | 'free' | 'songs' | 'editor';

export default function App() {
  // Se entra por «Aprender»: el camino para quien empieza.
  const [mode, setMode] = useState<AppMode>('learn');
  // Lo que se edita en el Editor: la grabación del modo libre o un MIDI abierto allí.
  const [editing, setEditing] = useState<Recording | null>(null);
  const session = useFlashcardSession();
  const freeNotes = useFreeModeNotes();
  // Sonido del piano virtual en todas las pestañas; volumen global en la cabecera.
  const piano = usePianoSound();
  const player = useSongPlayer(piano.play);

  // Dispatcher MIDI estable: delega cada evento a flashcards (que sigue
  // recibiendo y evaluando igual) y al modo libre. No filtra por modo, así su
  // identidad no depende de `mode` y no fuerza re-suscripciones. Se destructuran
  // los callbacks (ambos estables vía `useCallback`) para que las dependencias
  // sean identificadores simples.
  const handleFlashcardMidi = session.handleMidiEvent;
  const handleFreeMidi = freeNotes.handleMidiEvent;
  const handleSongMidi = player.handleMidiEvent;
  const learn = useLearn(piano.play, mode === 'learn');
  const handleLearnMidi = learn.handleMidiEvent;
  const handleMidi = useCallback(
    (event: NormalizedMidiNote | null) => {
      handleFlashcardMidi(event);
      handleFreeMidi(event);
      handleSongMidi(event);
      handleLearnMidi(event);
    },
    [handleFlashcardMidi, handleFreeMidi, handleSongMidi, handleLearnMidi],
  );

  const midi = useMidiInput(handleMidi);

  // Al salir del modo libre, limpiar las fichas y sus timers para no acumular
  // estado colgado al volver.
  const { clear: clearFreeNotes } = freeNotes;
  useEffect(() => {
    if (mode !== 'free') {
      clearFreeNotes();
    }
  }, [mode, clearFreeNotes]);

  // La canción no sigue sonando en otra pestaña.
  const { pause: pauseSong } = player;
  useEffect(() => {
    if (mode !== 'songs') {
      pauseSong();
    }
  }, [mode, pauseSong]);
  const songActive = mode === 'songs' && player.song !== null;

  const practiceActive =
    mode === 'flashcards' && session.practiceMode && session.exercise !== null;

  // En práctica con secuencia, el teclado resalta SOLO la nota actual (acotando
  // el índice por si se está en la fase de feedback). Para acordes/una nota se
  // resaltan todas las notas del ejercicio.
  const practiceTargets = (() => {
    if (!practiceActive) {
      return undefined;
    }
    const exercise = session.exercise!;
    if (exercise.playback === 'sequence' && exercise.expectedPitches.length > 1) {
      const index = Math.min(
        session.seqIndex,
        exercise.expectedPitches.length - 1,
      );
      return [exercise.expectedPitches[index]];
    }
    return exercise.expectedPitches;
  })();

  const learnActive = mode === 'learn';
  const targetPitches = learnActive ? learn.targets : songActive ? player.targets : practiceTargets;
  const fingerings = learnActive
    ? learn.fingerings
    : practiceActive && practiceTargets
      ? suggestFingerings(practiceTargets, session.exercise!.clef)
      : undefined;

  // Teclado: el rango de la canción en «Tocar»; en Flashcards con clave de fa
  // (o ambas) baja hasta Do2 para que se vean marcadas las notas graves.
  const keyboardRange = songActive
    ? player.range
    : mode === 'flashcards' && session.clefMode !== 'treble'
      ? { start: 36, end: 84 }
      : undefined;

  return (
    <div className={styles.shell}>
      <header className={styles.top}>
        <div className={styles.brand}>
          <strong>Piano Trainer</strong>
        </div>
        <nav className={styles.nav} aria-label="Modos">
          <button type="button" aria-current={mode === 'learn' ? 'page' : undefined} onClick={() => setMode('learn')}>Aprender</button>
          <button type="button" aria-current={mode === 'flashcards' ? 'page' : undefined} onClick={() => setMode('flashcards')}>Flashcards</button>
          <button type="button" aria-current={mode === 'free' ? 'page' : undefined} onClick={() => setMode('free')}>Modo libre</button>
          <button type="button" aria-current={mode === 'songs' ? 'page' : undefined} onClick={() => setMode('songs')}>Tocar</button>
          <button type="button" aria-current={mode === 'editor' ? 'page' : undefined} onClick={() => setMode('editor')}>Editor</button>
        </nav>
        <label className={styles.volume}>
          Sonido
          <Select<PianoSoundId>
            value={piano.sound}
            onChange={piano.setSound}
            options={Object.entries(PIANO_SOUNDS).map(([value, sound]) => ({
              value: value as PianoSoundId,
              label: sound.label,
            }))}
          />
        </label>
        <LevelMeter
          label="Piano"
          value={piano.volume}
          onChange={piano.setVolume}
          ariaLabel="Volumen del piano"
          title="Sonido de las notas que tocas. Bájalo a 0 si tu teclado ya suena."
        />
        <MidiStatus status={midi.status} devices={midi.devices} selectedDeviceId={midi.selectedDeviceId} errorMessage={midi.errorMessage} onSelectDevice={midi.selectDevice} onRetry={midi.retry} />
      </header>
      <main className={styles.main}>
        {mode === 'learn' ? (
          <LearnView learn={learn} />
        ) : mode === 'flashcards' ? (
          <FlashcardView session={session} />
        ) : mode === 'free' ? (
          <FreeView
            notes={freeNotes.notes}
            onEdit={(recording) => {
              setEditing(recording);
              setMode('editor');
            }}
          />
        ) : mode === 'songs' ? (
          <SongsView player={player} />
        ) : (
          <EditorView recording={editing} onOpen={setEditing} />
        )}
      </main>
      <footer className={styles.deck}>
        <IncomingNotes notes={midi.recentNotes} />
        <div className={styles.keys}>
          <PianoKeyboard pressedPitches={midi.pressedPitches} targetPitches={targetPitches} fingerings={fingerings} start={keyboardRange?.start} end={keyboardRange?.end} />
        </div>
      </footer>
    </div>
  );
}
