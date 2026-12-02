import { useEffect, useId, useRef, type CSSProperties } from 'react';
import {
  Accidental,
  Formatter,
  Renderer,
  Stave,
  StaveNote,
  Voice,
} from 'vexflow';
import { midiToVexKey } from '../../../core/music/pitch';
import type { Clef } from '../../../core/music/types';
import styles from './StaffNote.module.css';

// Dimensiones base en unidades VexFlow. El SVG se recorta (viewBox) a la franja
// del pentagrama y CSS lo escala para llenar su caja; el zoom multiplica ese
// tamaño. Es vectorial, así que escalar por CSS no pierde nitidez.
const BASE_WIDTH = 620;
const BASE_HEIGHT = 340;
// Franja visible: el pentagrama ± ~5 líneas adicionales, que cubre todo el
// rango de los ejercicios (Do2–Do6) con plicas y cursor. Fija, para que el
// tamaño de la notación no salte entre ejercicios.
const CROP_X = 10;
const CROP_WIDTH = 580;
const CROP_ABOVE = 55;
const CROP_HEIGHT = 160;
const STAVE_X = 20;
const STAVE_Y = 70;
const STAVE_WIDTH = 560;
const FORMAT_WIDTH = 480;
// Ancho de formateo reservado por nota en una secuencia; se acota al ancho útil
// del pentagrama para que varias notas no se amontonen sin salirse del stave.
const SEQUENCE_WIDTH_PER_NOTE = 110;

// Tintas del LCD (VexFlow pinta sobre SVG y no lee variables CSS, por eso se
// usan literales equivalentes a los tokens de `index.css`). En secuencia la nota
// actual va en la tinta más oscura y con un cursor debajo (no solo color); las
// siguientes, algo más claras; las ya tocadas, desvaídas pero visibles.
const COLOR_DEFAULT = '#1b1a17';
const COLOR_CURRENT = '#1f2a1c'; // --lcd-ink
const COLOR_UPCOMING = '#3c4a37'; // --lcd-muted
const COLOR_DONE = '#6b7a64'; // tinta del LCD desvaída
// Cursor bajo la nota actual: triángulo que apunta a la nota.
const CARET_GAP = 14;
const CARET_HALF_WIDTH = 7;
const CARET_HEIGHT = 9;

interface StaffNoteProps {
  pitches: number[];
  clef: Clef;
  /** Multiplicador sobre el tamaño que llena la caja (1 = ajustado). */
  zoom: number;
  /** `'sequence'` dibuja N notas en horizontal; `'simultaneous'` las apila. */
  playback: 'sequence' | 'simultaneous';
  /** Índice de la nota actual en la secuencia (para resaltarla). */
  currentIndex?: number;
}

export function StaffNote({
  pitches,
  clef,
  zoom,
  playback,
  currentIndex = 0,
}: StaffNoteProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const reactId = useId();
  const elementId = `staff-${reactId.replace(/:/g, '')}`;

  useEffect(() => {
    const host = hostRef.current;
    if (!host || pitches.length === 0) {
      return;
    }

    host.replaceChildren();

    const clefName = clef === 'bass' ? 'bass' : 'treble';
    const isSequence = playback === 'sequence' && pitches.length > 1;

    const renderer = new Renderer(host, Renderer.Backends.SVG);
    renderer.resize(BASE_WIDTH, BASE_HEIGHT);
    const context = renderer.getContext();
    context.setFillStyle(COLOR_DEFAULT);
    context.setStrokeStyle(COLOR_DEFAULT);

    const stave = new Stave(STAVE_X, STAVE_Y, STAVE_WIDTH);
    stave.addClef(clefName);
    stave.setContext(context).draw();

    let notes: StaveNote[];
    let formatWidth: number;

    if (isSequence) {
      // Una nota por tiempo (negras) en el orden de la melodía. Resalta la nota
      // actual; atenúa las ya tocadas; deja las futuras en el color normal.
      notes = pitches.map((pitch, index) => {
        const { key, accidental } = midiToVexKey(pitch);
        const note = new StaveNote({
          keys: [key],
          duration: 'q',
          clef: clefName,
        });
        if (accidental) {
          note.addModifier(new Accidental(accidental), 0);
        }
        const color =
          index < currentIndex
            ? COLOR_DONE
            : index === currentIndex
              ? COLOR_CURRENT
              : COLOR_UPCOMING;
        note.setStyle({ fillStyle: color, strokeStyle: color });
        return note;
      });
      formatWidth = Math.min(
        STAVE_WIDTH - 60,
        SEQUENCE_WIDTH_PER_NOTE * pitches.length,
      );
    } else {
      // Acorde o nota única: un StaveNote apilado con sus alteraciones.
      const sorted = [...pitches].sort((a, b) => a - b);
      const mapped = sorted.map((pitch) => midiToVexKey(pitch));
      const note = new StaveNote({
        keys: mapped.map((item) => item.key),
        duration: 'w',
        clef: clefName,
      });
      mapped.forEach((item, index) => {
        if (item.accidental) {
          note.addModifier(new Accidental(item.accidental), index);
        }
      });
      notes = [note];
      formatWidth = FORMAT_WIDTH;
    }

    const voice = new Voice({ numBeats: 4, beatValue: 4 });
    // En secuencia el número de negras varía (1–4), así que no siempre suman un
    // compás completo: modo flexible para que el Formatter no exija 4 tiempos.
    if (isSequence) {
      voice.setMode(Voice.Mode.SOFT);
    }
    voice.addTickables(notes);
    new Formatter().joinVoices([voice]).format([voice], formatWidth);
    voice.draw(context, stave);

    const current = isSequence ? notes[currentIndex] : undefined;
    if (current) {
      // Debajo de lo más bajo entre el pentagrama y la nota (líneas adicionales
      // o plica hacia abajo), para no tapar nada.
      const box = current.getBoundingBox();
      const tipY =
        Math.max(stave.getYForLine(4), box.getY() + box.getH()) + CARET_GAP;
      const centerX =
        (current.getNoteHeadBeginX() + current.getNoteHeadEndX()) / 2;
      context.setFillStyle(COLOR_CURRENT);
      context
        .beginPath()
        .moveTo(centerX, tipY)
        .lineTo(centerX - CARET_HALF_WIDTH, tipY + CARET_HEIGHT)
        .lineTo(centerX + CARET_HALF_WIDTH, tipY + CARET_HEIGHT)
        .closePath()
        .fill();
    }

    // Recorte a la franja del pentagrama; el tamaño lo pone CSS (resize dejó
    // anchos/altos en línea que lo impedirían).
    const svg = host.querySelector('svg');
    if (svg) {
      svg.setAttribute(
        'viewBox',
        `${CROP_X} ${stave.getYForLine(0) - CROP_ABOVE} ${CROP_WIDTH} ${CROP_HEIGHT}`,
      );
      // Proporción intrínseca = la del recorte (si el alto del contenedor no
      // está definido, el navegador la usa para calcularlo).
      svg.setAttribute('width', String(CROP_WIDTH));
      svg.setAttribute('height', String(CROP_HEIGHT));
      svg.removeAttribute('style');
    }
    host.removeAttribute('style');
  }, [pitches, clef, playback, currentIndex, elementId]);

  return (
    <div
      className={styles.wrap}
      style={{ '--staff-zoom': zoom } as CSSProperties}
    >
      <div ref={hostRef} id={elementId} className={styles.staff} />
    </div>
  );
}
