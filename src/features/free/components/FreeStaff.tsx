import { useEffect, useId, useRef } from 'react';
import { Renderer, Stave, StaveConnector } from 'vexflow';
import type { ClefMode } from '../../../core/music/types';
import {
  BASE_HEIGHT,
  BASE_WIDTH,
  STAVE_WIDTH,
  STAVE_X,
  stavesFor,
} from '../staffLayout';
import styles from './FreeStaff.module.css';

// VexFlow pinta sobre SVG y no lee variables CSS: literal equivalente al token.
const COLOR_DEFAULT = '#1b1a17';

interface FreeStaffProps {
  /** Clave: un pentagrama, o sistema de piano (sol arriba, fa abajo) en `'both'`. */
  clefMode?: ClefMode;
}

/**
 * Pentagrama(s) VACÍO(s) centrado(s), sin notas. El modo libre superpone las
 * notas tocadas como overlay de glyphs, así que este componente solo dibuja
 * los staves (y la llave + línea inicial cuando son dos).
 */
export function FreeStaff({ clefMode = 'treble' }: FreeStaffProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const reactId = useId();
  const elementId = `free-staff-${reactId.replace(/:/g, '')}`;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    host.replaceChildren();

    const renderer = new Renderer(host, Renderer.Backends.SVG);
    renderer.resize(BASE_WIDTH, BASE_HEIGHT);
    const context = renderer.getContext();
    context.setFillStyle(COLOR_DEFAULT);
    context.setStrokeStyle(COLOR_DEFAULT);

    const staves = stavesFor(clefMode).map(({ clef, y }) => {
      const stave = new Stave(STAVE_X, y, STAVE_WIDTH);
      stave.addClef(clef);
      stave.setContext(context).draw();
      return stave;
    });

    if (staves.length === 2) {
      const [top, bottom] = staves;
      new StaveConnector(top, bottom).setType('brace').setContext(context).draw();
      new StaveConnector(top, bottom).setType('singleLeft').setContext(context).draw();
    }
  }, [clefMode, elementId]);

  return (
    <div className={styles.wrap}>
      <div ref={hostRef} id={elementId} className={styles.staff} />
    </div>
  );
}
