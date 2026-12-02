let context: AudioContext | null = null;

/**
 * `AudioContext` único de la app (metrónomo, piano virtual): compartirlo evita
 * el límite de contextos del navegador y mantiene un solo reloj de audio.
 * Se crea al primer uso; el navegador solo lo deja sonar tras un gesto del
 * usuario en la página (clic o tecla), por eso se reanuda en cada uso.
 */
export function getAudioContext(): AudioContext {
  context ??= new AudioContext();
  if (context.state === 'suspended') {
    void context.resume();
  }
  return context;
}

/** Nodo de volumen propio conectado a la salida (uno por fuente de sonido). */
export function createOutput(volume: number): GainNode {
  const ctx = getAudioContext();
  const gain = ctx.createGain();
  gain.gain.value = volume;
  gain.connect(ctx.destination);
  return gain;
}
