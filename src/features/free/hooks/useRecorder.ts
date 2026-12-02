import { useCallback, useEffect, useRef, useState } from 'react';
import { MidiInputManager } from '../../../core/midi/MidiInputManager';
import type { Recording } from '../../../core/music/recording';
import type { NoteEvent } from '../../../core/music/types';
import type { useMetronome } from '../../../hooks/useMetronome';

export type RecorderPhase = 'idle' | 'countIn' | 'recording' | 'done';

// Una nota tocada un pelín antes del primer tiempo cuenta como en el tiempo 0
// (anticipación humana); antes de eso es de la cuenta atrás y se ignora.
const EARLY_TOLERANCE_MS = 150;
const TICK_MS = 100;
// Cuenta atrás sin metrónomo: 3 segundos.
const SILENT_COUNT_IN = 3;

type Metronome = ReturnType<typeof useMetronome>;

/**
 * Grabación del modo libre con el tempo y compás actuales. Respeta el
 * interruptor del metrónomo: encendido → se reinicia desde el 1, un compás de
 * cuenta atrás y sigue sonando; apagado → cuenta atrás de 3 s en silencio, y
 * el tiempo 0 es la primera nota. Guarda cada nota (MIDI o A–K) con inicio y duración
 * exactos (la partitura se cuantiza aparte, en `core/notation`). Expone
 * `recording` para la vista previa, la descarga y el Editor.
 */
export function useRecorder(metronome: Metronome) {
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [notes, setNotes] = useState<NoteEvent[]>([]);
  // Segundos grabados, o tiempos que faltan en la cuenta atrás.
  const [elapsed, setElapsed] = useState(0);
  const [countdown, setCountdown] = useState(0);
  // La grabación terminada (null si no hay o no tiene notas).
  const [recording, setRecording] = useState<Recording | null>(null);

  const t0Ref = useRef(0); // performance.now() del primer tiempo grabado
  const beatMsRef = useRef(0);
  // Sin metrónomo no hay cuenta atrás: el tiempo 0 es la primera nota tocada.
  const alignToFirstNoteRef = useRef(false);
  const notesRef = useRef<NoteEvent[]>([]);
  const openRef = useRef(new Map<number, { start: number; velocity: number }>());
  // Compás y tempo fijados al empezar (los controles se bloquean al grabar).
  const settingsRef = useRef({ bpm: metronome.bpm, meter: metronome.meter });

  const { start: startMetronome, running: metronomeRunning } = metronome;

  const record = useCallback(() => {
    const { bpm, meter } = metronome;
    settingsRef.current = { bpm, meter };
    alignToFirstNoteRef.current = !metronomeRunning;
    // Con metrónomo: se reinicia desde el 1 y la cuenta atrás es un compás de
    // clics (al tempo). Sin él: 3, 2, 1 en silencio, de segundo en segundo.
    // `beatMsRef` = lo que dura cada número de la cuenta atrás.
    beatMsRef.current = metronomeRunning ? (60 / bpm / meter.perBeat) * 1000 : 1000;
    const steps = metronomeRunning ? meter.clicks : SILENT_COUNT_IN;
    t0Ref.current =
      (metronomeRunning ? startMetronome() : performance.now()) + steps * beatMsRef.current;
    notesRef.current = [];
    openRef.current = new Map();
    setNotes([]);
    setRecording(null);
    setElapsed(0);
    setCountdown(steps);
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
    if (alignToFirstNoteRef.current && notesRef.current.length > 0) {
      const offset = notesRef.current[0].start;
      notesRef.current = notesRef.current.map((note) => ({ ...note, start: note.start - offset }));
    }
    setNotes([...notesRef.current]);
    if (notesRef.current.length > 0) {
      const { bpm, meter } = settingsRef.current;
      const [numerator, denominator] = meter.id.split('/').map(Number);
      // Hora local "AAAA-MM-DD-HHMM" (el formato sueco ya es AAAA-MM-DD HH:MM).
      const stamp = new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', '-').replace(':', '');
      setRecording({
        title: `Grabación ${stamp}`,
        fileName: `grabacion-${stamp}`,
        notes: [...notesRef.current],
        // El tempo MIDI cuenta negras; en 6/8 y 12/8 el metrónomo cuenta negras con puntillo.
        bpm: meter.perBeat === 3 ? bpm * 1.5 : bpm,
        numerator,
        denominator,
      });
    }
  }, []);

  const stop = useCallback(() => {
    if (phase === 'countIn') {
      // Cancelar en la cuenta atrás: no hay nada que guardar.
      setPhase('idle');
      return;
    }
    finish();
    setPhase('done');
  }, [phase, finish]);

  const discard = useCallback(() => {
    notesRef.current = [];
    setNotes([]);
    setRecording(null);
    setPhase('idle');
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

  return { phase, notes, elapsed, countdown, recording, record, stop, discard };
}
