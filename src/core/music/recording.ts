import { parseMidiFile, toMidiFile } from './midiFile';
import type { NoteEvent } from './types';

/** Una grabación del modo libre: notas exactas (segundos) + tempo y compás usados. */
export interface Recording {
  title: string;
  /** Nombre de archivo sin extensión. */
  fileName: string;
  notes: NoteEvent[];
  /** Tempo en negras por minuto. */
  bpm: number;
  numerator: number;
  denominator: number;
}

/** Descarga la grabación como `.mid`. */
export function downloadRecordingMidi(recording: Recording) {
  const data = toMidiFile(recording.notes, recording);
  const url = URL.createObjectURL(new Blob([data], { type: 'audio/midi' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${recording.fileName}.mid`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Abre un archivo MIDI como `Recording` (para el Editor). Lanza errores en español. */
export async function recordingFromMidiFile(file: File): Promise<Recording> {
  const doc = parseMidiFile(await file.arrayBuffer(), file.name);
  return {
    title: doc.title,
    fileName: file.name.replace(/\.midi?$/i, ''),
    notes: doc.notes,
    bpm: doc.tempo,
    numerator: doc.timeSignature.numerator,
    denominator: doc.timeSignature.denominator,
  };
}
