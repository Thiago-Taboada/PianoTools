import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { ClefSelector } from '../../../components/ClefSelector/ClefSelector';
import { Knob } from '../../../components/Knob/Knob';
import { Segmented } from '../../../components/Segmented/Segmented';
import { Switch } from '../../../components/Switch/Switch';
import { ScoreSheet } from '../../../components/ScoreSheet/ScoreSheet';
import { midiToSolfege } from '../../../core/music/pitch';
import {
  measureSeconds,
  onsetTicks,
  quantize,
  secondsPerTick,
} from '../../../core/notation/quantize';
import {
  MAX_SPEED,
  MIN_SPEED,
  type useSongPlayer,
} from '../hooks/useSongPlayer';
import { songEnd } from '../services/timeline';
import { PianoRoll } from './PianoRoll';
import styles from './SongsView.module.css';

type Player = ReturnType<typeof useSongPlayer>;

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
    rampUp,
    setRampUp,
    livePercent,
    waitMode,
    setWaitMode,
    hand,
    setHand,
    accompanyVolume,
    setAccompanyVolume,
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

  // Barra de progreso: la posición vive fuera de React, así que se pinta por
  // frame directamente en el estilo (sin re-renderizar).
  const progressRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!song) {
      return;
    }
    const end = songEnd(song.notes);
    let frame = 0;
    const draw = () => {
      const done = end > 0 ? Math.min(1, Math.max(0, getPosition() / end)) : 0;
      progressRef.current?.style.setProperty('transform', `scaleX(${done})`);
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [song, getPosition]);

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
            {/* Transporte: la acción principal manda; reiniciar y abrir otra
                pieza son botones cuadrados a su lado. */}
            <div className={styles.transport}>
              <button
                type="button"
                className={styles.primary}
                aria-keyshortcuts="Space"
                aria-label={playing ? 'Pausa' : countdown !== null ? 'Cancelar' : 'Reproducir'}
                title={playing ? 'Pausa (Espacio)' : countdown !== null ? 'Cancelar' : 'Reproducir (Espacio)'}
                onClick={togglePlay}
              >
                {/* Símbolos de transporte, como en un equipo; el nombre va en aria-label. */}
                {countdown !== null ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <rect x="6" y="6" width="12" height="12" rx="1.5" />
                  </svg>
                ) : playing ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
                  </svg>
                )}
                <kbd className={styles.kbd}>Espacio</kbd>
              </button>
              <button
                type="button"
                className={styles.iconButton}
                aria-label="Reiniciar"
                title="Reiniciar"
                onClick={restart}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7" />
                  <polyline points="3 3 3 9 9 9" />
                </svg>
              </button>
              <button
                type="button"
                className={styles.iconButton}
                aria-label="Abrir otro archivo"
                title="Abrir otro archivo (o arrástralo a la vista)"
                onClick={() => inputRef.current?.click()}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                </svg>
              </button>
            </div>

            <section className={styles.group} aria-label="Velocidad">
              <Knob
                label="Velocidad"
                ariaLabel="Velocidad de la pieza"
                value={Math.round(speed * 100)}
                min={MIN_SPEED * 100}
                max={MAX_SPEED * 100}
                step={5}
                onChange={(value) => setSpeed(value / 100)}
                valueText={`${Math.round(speed * 100)} %`}
                readout={`${Math.round(speed * 100)} %`}
                // Solo con aumento gradual: el interruptor de abajo ya dice si está apagado.
                detail={
                  !rampUp
                    ? undefined
                    : playing || livePercent !== Math.round(speed * 100)
                      ? `ahora ${livePercent} %`
                      : 'sube a 100 %'
                }
              />
              <Switch
                className={styles.compactSwitch}
                label="Subir hasta 100 %"
                title={
                  speed >= 1
                    ? 'Baja la velocidad por debajo de 100 % para subirla poco a poco hasta la normal'
                    : 'Empieza a esta velocidad y sube poco a poco hasta la normal al final de la pieza'
                }
                checked={rampUp}
                disabled={speed >= 1}
                onChange={setRampUp}
              />
            </section>

            <section className={styles.group} aria-label="Práctica">
              <Segmented<View>
                className={styles.fill}
                label="Vista"
                value={view}
                onChange={setView}
                options={[
                  { value: 'roll', label: 'Teclas', title: 'Teclas cayendo (piano roll)' },
                  { value: 'score', label: 'Partitura' },
                ]}
              />
              <Segmented<'wait' | 'flow'>
                className={styles.fill}
                label="Modo"
                value={waitMode ? 'wait' : 'flow'}
                onChange={(value) => setWaitMode(value === 'wait')}
                options={[
                  {
                    value: 'wait',
                    label: 'Esperar',
                    title: 'La pieza se para en cada nota hasta que la toques',
                  },
                  { value: 'flow', label: 'Seguir', title: 'Sigue el ritmo sin pararse' },
                ]}
              />
              <ClefSelector
                className={styles.fill}
                label="Tocar"
                value={hand}
                onChange={setHand}
              />
              {hand !== 'both' ? (
                <Knob
                  label="Acompañamiento"
                  ariaLabel="Volumen del acompañamiento (la clave que no tocas)"
                  value={Math.round(accompanyVolume * 100)}
                  min={0}
                  max={100}
                  step={5}
                  onChange={(value) => setAccompanyVolume(value / 100)}
                  valueText={accompanyVolume > 0 ? `${Math.round(accompanyVolume * 100)} %` : 'en silencio'}
                  readout={`${Math.round(accompanyVolume * 100)} %`}
                  detail={accompanyVolume > 0 ? `suena la clave de ${hand === 'treble' ? 'fa' : 'sol'}` : 'en silencio'}
                />
              ) : null}
            </section>
          </>
        ) : (
          // Sin pieza, abrir un archivo es la acción principal.
          <button
            type="button"
            className={styles.primary}
            onClick={() => inputRef.current?.click()}
          >
            Abrir archivo
          </button>
        )}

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
        {song ? (
          // Solo informa de por dónde va la pieza (sin interacción).
          <div className={styles.progress} aria-hidden="true">
            <span ref={progressRef} className={styles.progressFill} />
          </div>
        ) : null}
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
