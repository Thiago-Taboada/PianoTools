import { Midi } from '@tonejs/midi';
import type { MusicalDocument, NoteEvent } from './types';

/**
 * Convierte un archivo MIDI (`.mid`) al modelo musical interno.
 * `start` y `duration` van en SEGUNDOS (ya aplicados los cambios de tempo del
 * archivo). Se descartan las pistas de percusión (canal 10), que no son teclas.
 * Lanza un `Error` con mensaje en español si el archivo no es MIDI válido o no
 * tiene notas.
 */
export function parseMidiFile(data: ArrayBuffer, fileName: string): MusicalDocument {
  let midi: Midi;
  try {
    midi = new Midi(data);
  } catch {
    throw new Error('El archivo no es un MIDI válido.');
  }

  const tracks = midi.tracks.filter(
    (track) => !track.instrument.percussion && track.notes.length > 0,
  );

  const notes: NoteEvent[] = tracks
    .flatMap((track, trackIndex) =>
      track.notes.map((note, noteIndex) => ({
        id: `${trackIndex}-${noteIndex}`,
        pitch: note.midi,
        start: note.time,
        duration: note.duration,
        velocity: note.velocity,
        track: trackIndex,
        channel: track.channel,
      })),
    )
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch);

  if (notes.length === 0) {
    throw new Error('El archivo MIDI no tiene notas de piano.');
  }

  const timeSignature = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];

  return {
    title: midi.header.name.trim() || fileName.replace(/\.midi?$/i, ''),
    tempo: Math.round(midi.header.tempos[0]?.bpm ?? 120),
    timeSignature: { numerator: timeSignature[0], denominator: timeSignature[1] },
    notes,
    tracks: tracks.map((track, index) => ({
      id: String(index),
      name: track.name.trim() || track.instrument.name || `Pista ${index + 1}`,
      channel: track.channel,
    })),
  };
}

/**
 * Escribe notas (en segundos, como las de `parseMidiFile`) a un archivo MIDI
 * de una pista, con el tempo y el compás indicados. Las notas no se cuantizan:
 * se guarda exactamente lo tocado.
 */
export function toMidiFile(
  notes: NoteEvent[],
  options: { title: string; bpm: number; numerator: number; denominator: number },
): Uint8Array<ArrayBuffer> {
  const midi = new Midi();
  midi.header.name = options.title;
  midi.header.setTempo(options.bpm);
  midi.header.timeSignatures.push({
    ticks: 0,
    timeSignature: [options.numerator, options.denominator],
  });
  const track = midi.addTrack();
  track.name = 'Piano';
  for (const note of notes) {
    track.addNote({
      midi: note.pitch,
      time: note.start,
      duration: note.duration,
      velocity: note.velocity,
    });
  }
  // Copia a un ArrayBuffer propio: así es un BlobPart válido para descargarlo.
  return new Uint8Array(midi.toArray());
}
