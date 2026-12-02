/**
 * Indicación de tempo clásica para unos BPM (negras por minuto). Rangos
 * aproximados y comunes en los métodos de piano; los límites varían según la
 * fuente.
 */
export function tempoMarking(bpm: number): string {
  if (bpm < 60) return 'Largo';
  if (bpm < 76) return 'Adagio';
  if (bpm < 108) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 168) return 'Allegro';
  return 'Presto';
}

// Tempos redondos más usados en el metrónomo: «imanes» al arrastrar.
const TEMPO_MAGNETS = [60, 70, 80, 90, 100, 110, 120, 130, 140, 160, 180];
// A cuántos BPM atrae un imán: lo justo para no exigir precisión al arrastrar,
// sin impedir elegir los valores de en medio (con las flechas siempre van libres).
const MAGNET_RADIUS = 2;

/** Pega `bpm` al tempo común más cercano si está a `MAGNET_RADIUS` o menos. */
export function snapTempo(bpm: number): number {
  const magnet = TEMPO_MAGNETS.find((value) => Math.abs(value - bpm) <= MAGNET_RADIUS);
  return magnet ?? bpm;
}
