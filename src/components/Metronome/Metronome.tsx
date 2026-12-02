import { useRef, useState } from 'react';
import { snapTempo, tempoMarking } from '../../core/music/tempo';
import { LevelMeter } from '../LevelMeter/LevelMeter';
import { Select } from '../Select/Select';
import {
  clickLevel,
  MAX_BPM,
  METERS,
  MIN_BPM,
  type MeterId,
  type useMetronome,
} from '../../hooks/useMetronome';
import styles from './Metronome.module.css';

type MetronomeState = ReturnType<typeof useMetronome>;

interface MetronomeProps {
  metronome: MetronomeState;
  /** Bloquea tempo, compás y marcha (p. ej. mientras se graba). */
  locked?: boolean;
}

/** Controles del metrónomo: interruptor, tempo, compás, volumen y luces. */
export function Metronome({ metronome, locked = false }: MetronomeProps) {
  const { running, toggle, bpm, setBpm, meter, setMeter, volume, setVolume, beat } =
    metronome;
  // Recorrido del potenciómetro: 270° de MIN_BPM a MAX_BPM.
  const tempoAngle = ((bpm - MIN_BPM) / (MAX_BPM - MIN_BPM)) * 270;
  // Solo al arrastrar con el ratón el tempo se pega a los valores comunes; con
  // las flechas va de 1 en 1 (si no, quedaría atascado en el imán).
  const draggingRef = useRef(false);
  // Número de BPM escrito a mano: borrador mientras se edita (null = sin editar).
  const [bpmDraft, setBpmDraft] = useState<string | null>(null);
  const cancelDraftRef = useRef(false);
  const commitBpmDraft = () => {
    // Vacío o cancelado: se queda el tempo que había. setBpm limita a 40–208.
    if (!cancelDraftRef.current && bpmDraft) {
      setBpm(Number(bpmDraft));
    }
    cancelDraftRef.current = false;
    setBpmDraft(null);
  };
  const knobArc = `conic-gradient(from 225deg, var(--accent) 0deg ${tempoAngle}deg, var(--led-off) ${tempoAngle}deg 270deg, transparent 270deg)`;

  return (
    <div className={styles.metronome} role="group" aria-label="Metrónomo">
      {/* Tempo como potenciómetro: arco y puntero dibujados; el range real va
          encima, transparente (arrastre horizontal y flechas). */}
      <label className={styles.tempo}>
        <span className={styles.knob} style={{ background: knobArc }}>
          <span className={styles.cap} aria-hidden="true" />
          <span
            className={styles.dial}
            aria-hidden="true"
            style={{ transform: `rotate(${tempoAngle - 135}deg)` }}
          />
          <input
            type="range"
            min={MIN_BPM}
            max={MAX_BPM}
            aria-label="Tempo en BPM"
            value={bpm}
            disabled={locked}
            onPointerDown={() => {
              draggingRef.current = true;
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
            }}
            onChange={(event) => {
              const value = Number(event.target.value);
              setBpm(draggingRef.current ? snapTempo(value) : value);
            }}
          />
        </span>
        <span className={styles.tempoMeta}>
          Tempo
          <span className={styles.bpm}>
            <input
              className={styles.bpmNumber}
              type="text"
              inputMode="numeric"
              maxLength={3}
              aria-label={`Escribir tempo en BPM (${MIN_BPM}–${MAX_BPM})`}
              title={`Escribe el tempo (${MIN_BPM}–${MAX_BPM}) y pulsa Enter`}
              value={bpmDraft ?? String(bpm)}
              disabled={locked}
              onFocus={(event) => {
                setBpmDraft(String(bpm));
                event.currentTarget.select();
              }}
              onChange={(event) => setBpmDraft(event.target.value.replace(/\D/g, '').slice(0, 3))}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  cancelDraftRef.current = true;
                  event.currentTarget.blur();
                }
              }}
              onBlur={commitBpmDraft}
            />
            <span className={styles.bpmUnit}>BPM</span>
          </span>
          <span className={styles.marking}>{tempoMarking(bpm)}</span>
        </span>
      </label>
      <label
        className={styles.label}
        title="En 6/8 y 12/8 el tempo cuenta la negra con puntillo y suenan las corcheas."
      >
        Compás
        <Select<MeterId>
          value={meter.id}
          disabled={locked}
          onChange={setMeter}
          options={METERS.map((item) => ({ value: item.id, label: item.id }))}
        />
      </label>
      <LevelMeter
        className={styles.volume}
        label="Vol. metrónomo"
        value={volume}
        onChange={setVolume}
        ariaLabel="Volumen del metrónomo"
      />
      <label className={styles.switch}>
        <input
          type="checkbox"
          role="switch"
          checked={running}
          disabled={locked}
          onChange={toggle}
        />
        <span className={styles.track} aria-hidden="true" />
        Metrónomo
      </label>
      <div className={styles.beats} aria-hidden="true">
        {Array.from({ length: meter.clicks }, (_, index) => (
          <span
            key={index}
            className={[
              styles.beat,
              styles[clickLevel(meter, index)],
              beat === index ? styles.on : '',
            ]
              .filter(Boolean)
              .join(' ')}
          />
        ))}
      </div>
    </div>
  );
}
