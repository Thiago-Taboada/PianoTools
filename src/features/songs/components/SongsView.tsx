import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Select } from '../../../components/Select/Select';
import { ScoreSheet } from '../../../components/ScoreSheet/ScoreSheet';
import { midiToSolfege } from '../../../core/music/pitch';
import {
  measureSeconds,
  onsetTicks,
  quantize,
  secondsPerTick,
} from '../../../core/notation/quantize';
import type { Hand, useSongPlayer } from '../hooks/useSongPlayer';
import { PianoRoll } from './PianoRoll';
import styles from './SongsView.module.css';

type Player = ReturnType<typeof useSongPlayer>;

const SPEEDS = ['0.5', '0.75', '1'] as const;
type Speed = (typeof SPEEDS)[number];
type View = 'roll' | 'score';
const MEASURE_POLL_MS = 100;

// Con el foco en un control, Espacio es suyo (pulsar el botón, abrir el desplegable).
const INTERACTIVE_SELECTOR =
  'button, input, select, textarea, a, [role="listbox"], [role="option"]';

interface SongsViewProps {
  player: Player;
}

/**
 * Tocar: abrir un archivo (hoy MIDI; botón o arrastrar) y tocarlo con notas que caen
 * hacia el teclado. Mismas columnas que el pie (13rem + teclado) para que el
 * piano roll quede alineado con las teclas de abajo.
 */
export function SongsView({ player }: SongsViewProps) {
  const {
    song,
    error,
    loadFile,
    playing,
    countdown,
    togglePlay,
    restart,
    speed,
    setSpeed,
    waitMode,
    setWaitMode,
    hand,
    setHand,
    accompany,
    setAccompany,
    waiting,
    targets,
    range,
    getPosition,
  } = player;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState<View>('roll');
  const [activeMeasure, setActiveMeasure] = useState(0);
  const [nextTick, setNextTick] = useState<number | undefined>(undefined);

  // Misma pieza vista como partitura: cuantizada con el tempo y compás del archivo.
  const score = useMemo(
    () =>
      song
        ? quantize(song.notes, {
            bpm: song.tempo,
            numerator: song.timeSignature.numerator,
            denominator: song.timeSignature.denominator,
          })
        : null,
    [song],
  );

  // En la partitura se resaltan el compás que suena y la siguiente nota a
  // tocar (la posición vive fuera de React; se consulta cada 100 ms).
  useEffect(() => {
    if (view !== 'score' || !score) {
      return;
    }
    const measure = measureSeconds(score);
    const tick = secondsPerTick(score);
    const onsets = onsetTicks(score);
    const read = () => {
      const position = getPosition();
      setActiveMeasure(Math.max(0, Math.floor(position / measure)));
      // Media semicorchea de margen: en modo espera la posición se para justo en la nota.
      setNextTick(onsets.find((onset) => onset >= position / tick - 0.5));
    };
    read();
    const interval = window.setInterval(read, MEASURE_POLL_MS);
    return () => window.clearInterval(interval);
  }, [view, score, getPosition]);

  // Espacio = reproducir / pausar, sin soltar el teclado.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.repeat || !song) {
        return;
      }
      if ((event.target as Element | null)?.closest(INTERACTIVE_SELECTOR)) {
        return;
      }
      event.preventDefault();
      togglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [song, togglePlay]);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      void loadFile(file);
    }
  };

  return (
    <section
      className={styles.layout}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <aside className={styles.panel}>
        {/* Pantalla del panel: qué pieza hay y qué pasa ahora (lo que se mira
            entre nota y nota), siempre arriba y en el mismo sitio. */}
        <div className={styles.display}>
          {song ? (
            <>
              <strong className={styles.title}>{song.title}</strong>
              <span className={styles.meta}>
                {song.tempo} BPM · {song.notes.length} notas
              </span>
            </>
          ) : (
            <strong className={styles.title}>Sin archivo</strong>
          )}
          <p className={styles.status} role="status" aria-live="polite">
            {!song
              ? 'Abre un MIDI para empezar'
              : countdown !== null
                ? `Empieza en ${countdown}…`
                : waiting
                  ? `Toca ${targets.map((pitch) => midiToSolfege(pitch)).join(' · ')}`
                  : playing
                    ? 'Sonando…'
                    : 'En pausa'}
          </p>
        </div>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        {song ? (
          <>
            <div className={styles.transport}>
              <button
                type="button"
                className={styles.primary}
                aria-keyshortcuts="Space"
                onClick={togglePlay}
              >
                {playing ? 'Pausa' : countdown !== null ? 'Cancelar' : 'Reproducir'}
                <kbd className={styles.kbd}>Espacio</kbd>
              </button>
              <button type="button" className={styles.ghost} onClick={restart}>
                Reiniciar
              </button>
            </div>
            <div className={styles.settings}>
              <label className={styles.label}>
                Velocidad
                <Select<Speed>
                  value={String(speed) as Speed}
                  onChange={(value) => setSpeed(Number(value))}
                  options={SPEEDS.map((value) => ({
                    value,
                    label: `${Math.round(Number(value) * 100)} %`,
                  }))}
                />
              </label>
              <label className={styles.label}>
                Vista
                <Select<View>
                  value={view}
                  onChange={setView}
                  options={[
                    { value: 'roll', label: 'Teclas cayendo' },
                    { value: 'score', label: 'Partitura' },
                  ]}
                />
              </label>
              <label
                className={styles.label}
                title="Esperar: la canción se para en cada nota hasta que la toques."
              >
                Modo
                <Select<'wait' | 'flow'>
                  value={waitMode ? 'wait' : 'flow'}
                  onChange={(value) => setWaitMode(value === 'wait')}
                  options={[
                    { value: 'wait', label: 'Esperar mis notas' },
                    { value: 'flow', label: 'Seguir el ritmo' },
                  ]}
                />
              </label>
              <label
                className={styles.label}
                title="Las claves salen de las pistas del archivo; si solo hay una, se reparten en el Do4."
              >
                Tocar
                <Select<Hand>
                  value={hand}
                  onChange={setHand}
                  options={[
                    { value: 'both', label: 'Ambas claves' },
                    { value: 'treble', label: 'Clave de sol' },
                    { value: 'bass', label: 'Clave de fa' },
                  ]}
                />
              </label>
              {hand !== 'both' ? (
                <label className={styles.label}>
                  Clave no tocada
                  <Select<'on' | 'off'>
                    value={accompany ? 'on' : 'off'}
                    onChange={(value) => setAccompany(value === 'on')}
                    options={[
                      { value: 'on', label: 'Acompañamiento' },
                      { value: 'off', label: 'Silenciada' },
                    ]}
                  />
                </label>
              ) : null}
            </div>
          </>
        ) : null}

        {/* Sin pieza es la acción principal; con pieza, secundaria y al pie. */}
        <button
          type="button"
          className={`${song ? styles.ghost : styles.primary} ${song ? styles.openAgain : ''}`}
          onClick={() => inputRef.current?.click()}
        >
          {song ? 'Abrir otro archivo' : 'Abrir archivo'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".mid,.midi,audio/midi"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              void loadFile(file);
            }
            event.target.value = ''; // permite reabrir el mismo archivo
          }}
        />
      </aside>

      {/* Envoltorio para que la cuenta atrás tape el escenario aunque la partitura tenga scroll. */}
      <div className={styles.stageWrap}>
        <div
          className={`${styles.stage} ${view === 'score' && score ? styles.scoreStage : ''} ${dragging ? styles.dragging : ''}`}
        >
          {song && score && view === 'score' ? (
            <ScoreSheet score={score} activeMeasure={activeMeasure} nextTick={nextTick} />
          ) : song && range ? (
            <PianoRoll notes={song.notes} range={range} getPosition={getPosition} />
          ) : (
            <p className={styles.empty}>
              Arrastra aquí un archivo o pulsa «Abrir archivo». Por ahora, MIDI (.mid).
              <br />
              Las notas caerán hacia el teclado y podrás tocarlas.
            </p>
          )}
        </div>
        {countdown !== null ? (
          <p className={styles.countdown} aria-hidden="true">
            {countdown}
          </p>
        ) : null}
      </div>
    </section>
  );
}
