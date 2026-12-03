import { useCallback, useEffect, useRef, useState } from 'react';
import { createOutput } from '../core/audio/audioContext';
import { MidiInputManager } from '../core/midi/MidiInputManager';

interface PianoSound {
  label: string;
  /** Armónicos: [múltiplo de la frecuencia, forma de onda, amplitud]. */
  partials: [number, OscillatorType, number][];
  /** Tras el golpe inicial, baja a `sustain` × pico en `decay` s. */
  decay: number;
  sustain: number;
  /** Segundos hasta apagarse sola aunque se mantenga la tecla. */
  fade: number;
  /** Filtro paso bajo (Hz) para suavizar ondas brillantes; sin filtro si falta. */
  lowpass?: number;
}

/** Tipos de sonido del piano virtual (síntesis simple, sin muestras). */
export const PIANO_SOUNDS = {
  grand: {
    label: 'Piano de cola',
    partials: [
      [1, 'triangle', 1],
      [2, 'sine', 0.35],
      [3, 'sine', 0.12],
    ],
    decay: 0.5,
    sustain: 0.35,
    fade: 5,
  },
  bright: {
    label: 'Piano brillante',
    partials: [
      [1, 'sawtooth', 0.55],
      [2, 'triangle', 0.3],
      [4, 'sine', 0.1],
    ],
    decay: 0.35,
    sustain: 0.3,
    fade: 4,
    lowpass: 3500,
  },
  electric: {
    label: 'Piano eléctrico',
    partials: [
      [1, 'sine', 1],
      [2, 'sine', 0.2],
      [7, 'sine', 0.06], // el "tintineo" metálico de las púas
    ],
    decay: 1.2,
    sustain: 0.5,
    fade: 6,
  },
  harpsichord: {
    label: 'Clavecín',
    partials: [
      [1, 'sawtooth', 0.6],
      [2, 'square', 0.15],
    ],
    decay: 0.15,
    sustain: 0.2,
    fade: 1.5,
    lowpass: 5000,
  },
} satisfies Record<string, PianoSound>;

export type PianoSoundId = keyof typeof PIANO_SOUNDS;

const PEAK = 0.22; // por voz; varias teclas a la vez no deben saturar
const RELEASE_S = 0.12;

interface Voice {
  gain: GainNode;
  oscillators: OscillatorNode[];
}

function startVoice(
  output: GainNode,
  sound: PianoSound,
  pitch: number,
  velocity: number,
  level = 1,
): Voice {
  const context = output.context;
  const now = context.currentTime;
  const frequency = 440 * 2 ** ((pitch - 69) / 12);
  const peak = PEAK * Math.max(0.15, velocity / 127) * level;

  const gain = context.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(peak * sound.sustain, now + sound.decay);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + sound.fade);
  gain.connect(output);

  let input: AudioNode = gain;
  if (sound.lowpass) {
    const filter = context.createBiquadFilter();
    filter.frequency.value = sound.lowpass;
    filter.connect(gain);
    input = filter;
  }

  const oscillators = sound.partials.map(([multiple, type, amplitude]) => {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency * multiple;
    const partialGain = context.createGain();
    partialGain.gain.value = amplitude;
    oscillator.connect(partialGain).connect(input);
    oscillator.start(now);
    oscillator.stop(now + sound.fade);
    return oscillator;
  });
  return { gain, oscillators };
}

function releaseVoice({ gain, oscillators }: Voice) {
  const now = gain.context.currentTime;
  // Mantiene el valor actual (sin salto = sin chasquido) y apaga rápido.
  gain.gain.cancelAndHoldAtTime(now);
  gain.gain.setTargetAtTime(0, now, RELEASE_S / 3);
  oscillators.forEach((oscillator) => oscillator.stop(now + RELEASE_S * 2));
}

/**
 * Piano virtual: hace sonar las notas que llegan (MIDI o teclado A–K) mientras
 * el componente que lo usa está montado (hoy `App`: todas las pestañas). Se
 * suscribe directamente al gestor MIDI. `sound` elige el timbre. Volumen 0 = silencio (útil si
 * el teclado MIDI ya suena por su cuenta).
 * shortcut: síntesis simple, sin muestras reales ni pedal de sustain; cambiar a
 * muestras (soundfont) si se quiere un timbre de piano realista.
 */
export function usePianoSound() {
  const [volume, setVolume] = useState(0.7);
  const [sound, setSound] = useState<PianoSoundId>('grand');
  const outputRef = useRef<GainNode | null>(null);
  const volumeRef = useRef(volume);
  const soundRef = useRef(sound);

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    volumeRef.current = volume;
    if (outputRef.current) {
      outputRef.current.gain.value = volume;
    }
  }, [volume]);

  useEffect(() => {
    const voices = new Map<number, Voice>();
    const unsubscribe = MidiInputManager.getInstance().subscribe((_, event) => {
      if (!event) {
        return;
      }
      const playing = voices.get(event.pitch);
      if (playing) {
        releaseVoice(playing);
        voices.delete(event.pitch);
      }
      if (event.type === 'note-on' && volumeRef.current > 0) {
        outputRef.current ??= createOutput(volumeRef.current);
        voices.set(
          event.pitch,
          startVoice(
            outputRef.current,
            PIANO_SOUNDS[soundRef.current],
            event.pitch,
            event.velocity,
          ),
        );
      }
    });
    return () => {
      unsubscribe();
      voices.forEach(releaseVoice);
    };
  }, []);

  /**
   * Hace sonar notas desde código (demostraciones, acompañamiento), sin pasar
   * por la entrada MIDI. `level` (0–1) escala su volumen sobre el general.
   */
  const play = useCallback((pitches: number[], seconds: number, level = 1) => {
    if (volumeRef.current === 0 || level <= 0) {
      return;
    }
    outputRef.current ??= createOutput(volumeRef.current);
    const output = outputRef.current;
    const voices = pitches.map((pitch) =>
      startVoice(output, PIANO_SOUNDS[soundRef.current], pitch, 90, level),
    );
    window.setTimeout(() => voices.forEach(releaseVoice), seconds * 1000);
  }, []);

  return { volume, setVolume, sound, setSound, play };
}
