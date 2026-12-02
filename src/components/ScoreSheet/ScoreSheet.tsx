import { useEffect, useRef, useState } from 'react';
import {
  Accidental,
  Beam,
  Dot,
  Formatter,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Voice,
  type RenderContext,
} from 'vexflow';
import { midiToVexKey } from '../../core/music/pitch';
import type { Score, ScoreEvent } from '../../core/notation/quantize';
import styles from './ScoreSheet.module.css';

// VexFlow pinta sobre SVG y no lee variables CSS: literal equivalente al token.
const INK = '#1b1a17';
const MARGIN_X = 30; // sitio para la llave
const MIN_MEASURE = 230;
const SYSTEM_HEIGHT = 230;
const BASS_OFFSET = 95;
// Caja del compás resaltado, relativa a la línea (del pentagrama de sol al de fa).
const HIGHLIGHT_TOP = 40;
const HIGHLIGHT_HEIGHT = BASS_OFFSET + 70;

interface ScoreSheetProps {
  score: Score;
  /** Si se indica, solo se dibujan estas líneas (vista previa). */
  maxLines?: number;
  /** Compás a resaltar (posición de reproducción); se desplaza hasta él. */
  activeMeasure?: number;
  /** Inicio (semicorcheas) de la siguiente nota a tocar; se colorea. */
  nextTick?: number;
}

/** Grupos SVG de cada ataque por su inicio, para colorear sin redibujar. */
type NoteGroups = Map<number, SVGElement[]>;

type Staff = 'treble' | 'bass';

function toNote(event: ScoreEvent, clef: Staff): StaveNote {
  const rest = event.pitches.length === 0;
  const keys = rest
    ? [clef === 'treble' ? 'b/4' : 'd/3']
    : event.pitches.map((pitch) => midiToVexKey(pitch).key);
  const note = new StaveNote({
    keys,
    clef,
    duration: `${event.duration}${event.dotted ? 'd' : ''}${rest ? 'r' : ''}`,
    autoStem: true,
  });
  event.pitches.forEach((pitch, index) => {
    const { accidental } = midiToVexKey(pitch);
    if (accidental) {
      note.addModifier(new Accidental(accidental), index);
    }
  });
  if (event.dotted) {
    Dot.buildAndAttach([note], { all: true });
  }
  return note;
}

/** Dibuja una línea (sistema de piano) con los compases indicados. */
function drawSystem(
  context: RenderContext,
  score: Score,
  first: number,
  count: number,
  y: number,
  measureWidth: number,
  groups: NoteGroups,
) {
  const timeSig = `${score.numerator}/${score.denominator}`;
  // Ligadura pendiente por pentagrama (solo dentro de la línea).
  const pending: Record<Staff, { note: StaveNote; event: ScoreEvent } | null> = {
    treble: null,
    bass: null,
  };

  for (let offset = 0; offset < count; offset += 1) {
    const index = first + offset;
    const measure = score.measures[index];
    const x = MARGIN_X + offset * measureWidth;
    const staves = { treble: new Stave(x, y, measureWidth), bass: new Stave(x, y + BASS_OFFSET, measureWidth) };
    for (const staff of ['treble', 'bass'] as const) {
      if (offset === 0) {
        staves[staff].addClef(staff);
      }
      if (index === 0) {
        staves[staff].addTimeSignature(timeSig);
      }
    }
    // Las notas de sol y fa empiezan en la misma X.
    const startX = Math.max(staves.treble.getNoteStartX(), staves.bass.getNoteStartX());
    staves.treble.setNoteStartX(startX);
    staves.bass.setNoteStartX(startX);
    staves.treble.setContext(context).draw();
    staves.bass.setContext(context).draw();

    if (offset === 0) {
      new StaveConnector(staves.treble, staves.bass).setType('brace').setContext(context).draw();
    }
    new StaveConnector(staves.treble, staves.bass).setType('singleLeft').setContext(context).draw();
    new StaveConnector(staves.treble, staves.bass).setType('singleRight').setContext(context).draw();

    const notes = {
      treble: measure.treble.map((event) => toNote(event, 'treble')),
      bass: measure.bass.map((event) => toNote(event, 'bass')),
    };
    const voices = (['treble', 'bass'] as const).map((staff) =>
      new Voice({ numBeats: score.numerator, beatValue: score.denominator })
        .setMode(Voice.Mode.SOFT)
        .addTickables(notes[staff]),
    );
    const beams = (['treble', 'bass'] as const).flatMap((staff) =>
      Beam.generateBeams(notes[staff], { groups: Beam.getDefaultBeamGroups(timeSig) }),
    );
    new Formatter()
      .joinVoices([voices[0]])
      .joinVoices([voices[1]])
      .format(voices, staves.treble.getNoteEndX() - startX - 10);
    voices[0].draw(context, staves.treble);
    voices[1].draw(context, staves.bass);
    beams.forEach((beam) => beam.setContext(context).draw());

    for (const staff of ['treble', 'bass'] as const) {
      measure[staff].forEach((event, i) => {
        const element = notes[staff][i].getSVGElement();
        if (element && event.pitches.length > 0 && !event.continued) {
          groups.set(event.start, [...(groups.get(event.start) ?? []), element]);
        }
      });
    }

    for (const staff of ['treble', 'bass'] as const) {
      measure[staff].forEach((event, i) => {
        const note = notes[staff][i];
        const previous = pending[staff];
        if (previous) {
          const indexes = previous.event.pitches.map((_, k) => k);
          new StaveTie({
            firstNote: previous.note,
            lastNote: note,
            firstIndexes: indexes,
            lastIndexes: indexes,
          })
            .setContext(context)
            .draw();
        }
        pending[staff] = event.tie ? { note, event } : null;
      });
    }
  }
}

/** Reparto de compases en líneas según el ancho (lo usan el dibujo y el resaltado). */
function layoutFor(width: number, measures: number, maxLines?: number) {
  const perLine = Math.max(1, Math.floor((width - MARGIN_X) / MIN_MEASURE));
  const totalLines = Math.ceil(measures / perLine);
  return {
    perLine,
    lines: maxLines ? Math.min(maxLines, totalLines) : totalLines,
    measureWidth: (width - MARGIN_X - 10) / perLine,
  };
}

/**
 * Partitura de piano (sol + fa) dibujada con VexFlow a partir de un `Score`.
 * Reparte los compases en líneas según el ancho disponible.
 * shortcut: las ligaduras que cruzan de una línea a otra no se dibujan.
 */
export function ScoreSheet({ score, maxLines, activeMeasure, nextTick }: ScoreSheetProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const groupsRef = useRef<NoteGroups>(new Map());
  const layout = layoutFor(width, score.measures.length, maxLines);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || width === 0) {
      return;
    }
    host.replaceChildren();
    groupsRef.current = new Map();
    const { perLine, lines, measureWidth } = layoutFor(width, score.measures.length, maxLines);

    const renderer = new Renderer(host, Renderer.Backends.SVG);
    renderer.resize(width, lines * SYSTEM_HEIGHT);
    const context = renderer.getContext();
    context.setFillStyle(INK);
    context.setStrokeStyle(INK);

    for (let line = 0; line < lines; line += 1) {
      const first = line * perLine;
      const count = Math.min(perLine, score.measures.length - first);
      drawSystem(context, score, first, count, line * SYSTEM_HEIGHT + 20, measureWidth, groupsRef.current);
    }
  }, [score, maxLines, width]);

  // Va después del dibujo: tras redibujar, vuelve a marcar la nota siguiente.
  useEffect(() => {
    if (nextTick === undefined) {
      return;
    }
    const elements = groupsRef.current.get(nextTick) ?? [];
    elements.forEach((element) => element.classList.add(styles.next));
    return () => elements.forEach((element) => element.classList.remove(styles.next));
  }, [nextTick, score, maxLines, width]);

  useEffect(() => {
    highlightRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeMeasure, width]);

  const showHighlight =
    activeMeasure !== undefined && width > 0 && activeMeasure < layout.lines * layout.perLine;

  return (
    <div className={styles.wrap}>
      <div ref={hostRef} className={styles.sheet} />
      {showHighlight ? (
        <div
          ref={highlightRef}
          className={styles.highlight}
          style={{
            left: MARGIN_X + (activeMeasure % layout.perLine) * layout.measureWidth,
            top: Math.floor(activeMeasure / layout.perLine) * SYSTEM_HEIGHT + HIGHLIGHT_TOP,
            width: layout.measureWidth,
            height: HIGHLIGHT_HEIGHT,
          }}
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}
