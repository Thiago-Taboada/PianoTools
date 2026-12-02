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

  return (
    <div className={styles.metronome} role="group" aria-label="Metrónomo">
      <label className={styles.label}>
        Tempo: {bpm} BPM
        <input
          className={styles.slider}
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          value={bpm}
          disabled={locked}
          onChange={(event) => setBpm(Number(event.target.value))}
        />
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
      <label className={styles.label}>
        Vol. metrónomo: {Math.round(volume * 100)} %
        <input
          className={styles.slider}
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          onChange={(event) => setVolume(Number(event.target.value) / 100)}
        />
      </label>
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
