import { useCallback, useEffect, useRef, useState } from 'react';
import { createOutput, getAudioContext } from '../core/audio/audioContext';

export const MIN_BPM = 40;
export const MAX_BPM = 208;
export const DEFAULT_BPM = 90;

/**
 * Compases. `clicks` = clics por compás; `perBeat` = clics por pulso. En los
 * compases compuestos (6/8, 12/8) el tempo cuenta la negra con puntillo y
 * suenan las tres corcheas de cada pulso.
 */
export const METERS = [
  { id: '2/4', clicks: 2, perBeat: 1 },
  { id: '3/4', clicks: 3, perBeat: 1 },
  { id: '4/4', clicks: 4, perBeat: 1 },
  { id: '6/8', clicks: 6, perBeat: 3 },
  { id: '12/8', clicks: 12, perBeat: 3 },
] as const;

export type Meter = (typeof METERS)[number];
export type MeterId = Meter['id'];

/** Fuerza de un clic: el 1 del compás, el inicio de cada pulso compuesto, o el resto. */
export function clickLevel(meter: Meter, index: number): 'strong' | 'medium' | 'weak' {
  if (index === 0) {
    return 'strong';
  }
  return meter.perBeat > 1 && index % meter.perBeat === 0 ? 'medium' : 'weak';
}

const CLICK_SOUND = {
  strong: { frequency: 1600, gain: 0.6 },
  medium: { frequency: 1300, gain: 0.45 },
  weak: { frequency: 1000, gain: 0.35 },
};

// Planificador "con anticipación": cada TICK_MS se programan en el reloj de
// audio los clics de los próximos LOOKAHEAD_S. Así el ritmo lo marca el reloj
// de audio (preciso) y no los temporizadores de JS (que se retrasan).
const LOOKAHEAD_S = 0.1;
const TICK_MS = 25;
const CLICK_S = 0.03;

function scheduleClick(output: GainNode, time: number, level: keyof typeof CLICK_SOUND) {
  const context = output.context;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = CLICK_SOUND[level].frequency;
  gain.gain.setValueAtTime(CLICK_SOUND[level].gain, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + CLICK_S);
  oscillator.connect(gain).connect(output);
  oscillator.start(time);
  oscillator.stop(time + CLICK_S);
}

/**
 * Metrónomo con Web Audio (sin dependencias). `beat` es el clic que suena
 * ahora (0 = primero del compás) para el indicador visual, o `null` parado.
 * Cambiar tempo, compás o volumen en marcha se aplica al siguiente clic.
 */
export function useMetronome() {
  const [running, setRunning] = useState(false);
  const [bpm, setBpmState] = useState(DEFAULT_BPM);
  const [meter, setMeterState] = useState<Meter>(METERS[2]);
  const [volume, setVolume] = useState(0.8);
  const [beat, setBeat] = useState<number | null>(null);

  const outputRef = useRef<GainNode | null>(null);
  // Instante (reloj de audio) del primer clic de la marcha actual; `runId`
  // reinicia el planificador aunque ya estuviera sonando.
  const firstClickRef = useRef(0);
  const [runId, setRunId] = useState(0);
  const bpmRef = useRef(bpm);
  const meterRef = useRef(meter);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);
  useEffect(() => {
    meterRef.current = meter;
  }, [meter]);
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.gain.value = volume;
    }
  }, [volume]);

  const setBpm = useCallback((value: number) => {
    setBpmState(Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(value) || DEFAULT_BPM)));
  }, []);

  const setMeter = useCallback((id: MeterId) => {
    setMeterState(METERS.find((item) => item.id === id) ?? METERS[2]);
  }, []);

  /**
   * Arranca (o reinicia) desde el primer tiempo del compás y devuelve cuándo
   * sonará ese primer clic en la escala de `performance.now()`, para que otros
   * (la grabación) cuadren con él.
   */
  const start = useCallback((): number => {
    // Se crea al pulsar: el navegador solo deja sonar audio tras un gesto.
    outputRef.current ??= createOutput(volume);
    const context = getAudioContext();
    firstClickRef.current = context.currentTime + 0.1;
    setRunning(true);
    setRunId((id) => id + 1);
    // getOutputTimestamp descuenta la latencia de salida; si aún no tiene
    // datos (contexto recién creado) se usa el reloj de audio sin más.
    const { contextTime, performanceTime } = context.getOutputTimestamp();
    return performanceTime
      ? performanceTime + (firstClickRef.current - (contextTime ?? 0)) * 1000
      : performance.now() + (firstClickRef.current - context.currentTime) * 1000;
  }, [volume]);

  const stop = useCallback(() => setRunning(false), []);

  const toggle = useCallback(() => {
    if (running) {
      stop();
    } else {
      start();
    }
  }, [running, start, stop]);

  useEffect(() => {
    const output = outputRef.current;
    if (!running || !output) {
      return;
    }
    const context = getAudioContext();
    let nextTime = Math.max(firstClickRef.current, context.currentTime + 0.05);
    let count = 0;
    const visualTimers = new Set<number>();

    const schedule = () => {
      while (nextTime < context.currentTime + LOOKAHEAD_S) {
        const current = meterRef.current;
        const index = count % current.clicks;
        scheduleClick(output, nextTime, clickLevel(current, index));
        // La luz se enciende cuando el clic suena de verdad.
        const timer = window.setTimeout(
          () => {
            visualTimers.delete(timer);
            setBeat(index);
          },
          Math.max(0, (nextTime - context.currentTime) * 1000),
        );
        visualTimers.add(timer);
        nextTime += 60 / bpmRef.current / current.perBeat;
        count += 1;
      }
    };

    schedule();
    const interval = window.setInterval(schedule, TICK_MS);
    return () => {
      window.clearInterval(interval);
      visualTimers.forEach((timer) => window.clearTimeout(timer));
      setBeat(null);
    };
  }, [running, runId]);

  return {
    running,
    toggle,
    start,
    stop,
    bpm,
    setBpm,
    meter,
    setMeter,
    volume,
    setVolume,
    beat,
  };
}
