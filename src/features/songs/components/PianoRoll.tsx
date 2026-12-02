import { useEffect, useRef } from 'react';
import { keyRects } from '../../../components/PianoKeyboard/keyLayout';
import type { NoteEvent } from '../../../core/music/types';
import styles from './PianoRoll.module.css';

// Segundos de música visibles de arriba abajo.
const WINDOW_S = 3;

interface PianoRollProps {
  notes: NoteEvent[];
  /** Mismo rango que el teclado de abajo, para que cada bloque caiga en su tecla. */
  range: { start: number; end: number };
  /** Posición actual (s); se lee en cada frame sin pasar por React. */
  getPosition: () => number;
}

function readColor(element: Element, name: string): string {
  return getComputedStyle(element).getPropertyValue(name).trim();
}

/**
 * Bloques que caen hacia el teclado: eje X = tecla (geometría de `keyLayout`),
 * eje Y = tiempo; la línea de impacto es el borde inferior. Canvas redibujado
 * en cada frame a partir de `getPosition()`.
 */
export function PianoRoll({ notes, range, getPosition }: PianoRollProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) {
      return;
    }

    const rects = keyRects(range.start, range.end);
    const rectByPitch = new Map(rects.map((rect) => [rect.pitch, rect]));
    const colors = {
      lane: readColor(canvas, '--roll-lane'),
      octave: readColor(canvas, '--roll-octave'),
      white: readColor(canvas, '--accent'),
      black: readColor(canvas, '--roll-black-note'),
      active: readColor(canvas, '--roll-active'),
      impact: readColor(canvas, '--accent'),
    };

    let frame = 0;
    const draw = () => {
      const ratio = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      // Carriles de teclas negras y líneas de Do para orientarse.
      for (const rect of rects) {
        const x = (rect.left / 100) * width;
        if (rect.black) {
          context.fillStyle = colors.lane;
          context.fillRect(x, 0, (rect.width / 100) * width, height);
        } else if (rect.pitch % 12 === 0) {
          context.fillStyle = colors.octave;
          context.fillRect(Math.round(x), 0, 1, height);
        }
      }

      const position = getPosition();
      const pxPerSecond = height / WINDOW_S;
      for (const note of notes) {
        if (note.start > position + WINDOW_S) {
          break; // ordenadas por inicio: el resto aún no se ve
        }
        if (note.start + note.duration < position) {
          continue;
        }
        const rect = rectByPitch.get(note.pitch);
        if (!rect) {
          continue;
        }
        const bottom = height - (note.start - position) * pxPerSecond;
        const top = height - (note.start + note.duration - position) * pxPerSecond;
        const sounding = note.start <= position;
        context.fillStyle = sounding ? colors.active : rect.black ? colors.black : colors.white;
        const x = (rect.left / 100) * width + 1;
        const w = Math.max(2, (rect.width / 100) * width - 2);
        context.beginPath();
        context.roundRect(x, top, w, Math.max(4, bottom - top - 1), 3);
        context.fill();
      }

      context.fillStyle = colors.impact;
      context.fillRect(0, height - 2, width, 2);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [notes, range, getPosition]);

  return <canvas ref={canvasRef} className={styles.roll} aria-hidden="true" />;
}
