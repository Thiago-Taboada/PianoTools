import { useCallback, useEffect, useRef, useState } from 'react';
import { MidiInputManager } from '../../../core/midi/MidiInputManager';
import { toMidiFile } from '../../../core/music/midiFile';
import type { NoteEvent } from '../../../core/music/types';
import type { useMetronome } from '../../../hooks/useMetronome';

export type RecorderPhase = 'idle' | 'countIn' | 'recording' | 'done';

// Una nota tocada un pelín antes del primer tiempo cuenta como en el tiempo 0
// (anticipación humana); antes de eso es de la cuenta atrás y se ignora.
const EARLY_TOLERANCE_MS = 150;
const TICK_MS = 100;

type Metronome = ReturnType<typeof useMetronome>;

/**
 * Grabación del modo libre: un compás de cuenta atrás con el metrónomo y luego
 * guarda cada nota (MIDI o A–K) con su inicio y duración exactos, sin
 * cuantizar. El metrónomo sigue sonando mientras se graba (bajar su volumen
 * para no oírlo) y al terminar vuelve a como estaba. Se descarga como MIDI.
 */
export function useRecorder(metronome: Metronome) {
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [notes, setNotes] = useState<NoteEvent[]>([]);
  // Segundos grabados, o tiempos que faltan en la cuenta atrás.
  const [elapsed, setElapsed] = useState(0);
  const [countdown, setCountdown] = useState(0);

  const t0Ref = useRef(0); // performance.now() del primer tiempo grabado
  const beatMsRef = useRef(0);
  const metronomeWasOnRef = useRef(false);
  const notesRef = useRef<NoteEvent[]>([]);
  const openRef = useRef(new Map<number, { start: number; velocity: number }>());
  // Compás y tempo fijados al empezar (los controles se bloquean al grabar).
  const settingsRef = useRef({ bpm: metronome.bpm, meter: metronome.meter });

  const { start: startMetronome, stop: stopMetronome, running: metronomeRunning } = metronome;

  const record = useCallback(() => {
    const { bpm, meter } = metronome;
    settingsRef.current = { bpm, meter };
    metronomeWasOnRef.current = metronomeRunning;
    beatMsRef.current = (60 / bpm / meter.perBeat) * 1000;
    // Cuenta atrás = un compás entero de clics.
    t0Ref.current = startMetronome() + meter.clicks * beatMsRef.current;
    notesRef.current = [];
    openRef.current = new Map();
    setNotes([]);
    setElapsed(0);
    setCountdown(meter.clicks);
    setPhase('countIn');
  }, [metronome, metronomeRunning, startMetronome]);

  const finish = useCallback(() => {
    const now = (performance.now() - t0Ref.current) / 1000;
    // Las teclas aún pulsadas se cierran al detener.
    openRef.current.forEach(({ start, velocity }, pitch) => {
      notesRef.current.push({
        id: `${notesRef.current.length}`,
        pitch,
        start,
        duration: Math.max(0.05, now - start),
        velocity,
        track: 0,
      });
    });
    openRef.current = new Map();
    notesRef.current.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    setNotes([...notesRef.current]);
    if (!metronomeWasOnRef.current) {
      stopMetronome();
    }
  }, [stopMetronome]);

  const stop = useCallback(() => {
    if (phase === 'countIn') {
      // Cancelar en la cuenta atrás: no hay nada que guardar.
      if (!metronomeWasOnRef.current) {
        stopMetronome();
      }
      setPhase('idle');
      return;
    }
    finish();
    setPhase('done');
  }, [phase, finish, stopMetronome]);

  const discard = useCallback(() => {
    notesRef.current = [];
    setNotes([]);
    setPhase('idle');
  }, []);

  const download = useCallback(() => {
    const { bpm, meter } = settingsRef.current;
    const [numerator, denominator] = meter.id.split('/').map(Number);
    // Hora local "AAAA-MM-DD-HHMM" (el formato sueco ya es AAAA-MM-DD HH:MM).
    const stamp = new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', '-').replace(':', '');
    // El tempo MIDI cuenta negras; en 6/8 y 12/8 el metrónomo cuenta negras con puntillo.
    const quarterBpm = meter.perBeat === 3 ? bpm * 1.5 : bpm;
    const data = toMidiFile(notesRef.current, {
      title: `Grabación ${stamp}`,
      bpm: quarterBpm,
      numerator,
      denominator,
    });
    const url = URL.createObjectURL(new Blob([data], { type: 'audio/midi' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `grabacion-${stamp}.mid`;
    link.click();
    URL.revokeObjectURL(url);
  }, []);

  // Reloj de la cuenta atrás y del tiempo grabado (solo para mostrar).
  useEffect(() => {
    if (phase !== 'countIn' && phase !== 'recording') {
      return;
    }
    const interval = window.setInterval(() => {
      const sinceStart = performance.now() - t0Ref.current;
      if (sinceStart < 0) {
        setCountdown(Math.ceil(-sinceStart / beatMsRef.current));
      } else {
        setPhase('recording');
        setElapsed(sinceStart / 1000);
      }
    }, TICK_MS);
    return () => window.clearInterval(interval);
  }, [phase]);

  // Captura de notas durante la cuenta atrás (por si se anticipa) y la grabación.
  const capturing = phase === 'countIn' || phase === 'recording';
  useEffect(() => {
    if (!capturing) {
      return;
    }
    return MidiInputManager.getInstance().subscribe((_, event) => {
      if (!event) {
        return;
      }
      const ms = event.timestamp - t0Ref.current;
      if (event.type === 'note-on') {
        if (ms < -EARLY_TOLERANCE_MS) {
          return;
        }
        openRef.current.set(event.pitch, {
          start: Math.max(0, ms / 1000),
          velocity: event.velocity / 127,
        });
        return;
      }
      const open = openRef.current.get(event.pitch);
      if (!open) {
        return;
      }
      openRef.current.delete(event.pitch);
      notesRef.current.push({
        id: `${notesRef.current.length}`,
        pitch: event.pitch,
        start: open.start,
        duration: Math.max(0.05, ms / 1000 - open.start),
        velocity: open.velocity,
        track: 0,
      });
      setNotes([...notesRef.current]);
    });
  }, [capturing]);

  return { phase, notes, elapsed, countdown, record, stop, discard, download };
}
