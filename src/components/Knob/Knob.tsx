import type { ReactNode } from 'react';
import styles from './Knob.module.css';

interface KnobProps {
  /** Etiqueta serigrafiada junto a la perilla. */
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Nombre accesible del range (si no, `label`). */
  ariaLabel?: string;
  /** Texto que leen los lectores de pantalla (p. ej. «80 %»). */
  valueText?: string;
  /** Lectura grande bajo la etiqueta (p. ej. «80 %»). */
  readout: ReactNode;
  /** Línea pequeña bajo la lectura. */
  detail?: ReactNode;
  disabled?: boolean;
}

/**
 * Potenciómetro continuo, como el tempo del metrónomo: arco naranja de 270°
 * y puntero dibujados; el `<input type="range">` real va encima,
 * transparente (arrastre horizontal, flechas, foco y lectores).
 */
export function Knob({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  ariaLabel,
  valueText,
  readout,
  detail,
  disabled = false,
}: KnobProps) {
  const angle = ((value - min) / (max - min)) * 270;
  const arc = `conic-gradient(from 225deg, var(--accent) 0deg ${angle}deg, var(--led-off) ${angle}deg 270deg, transparent 270deg)`;
  return (
    <label className={styles.knobRow}>
      <span className={styles.knob} style={{ background: arc }}>
        <span className={styles.cap} aria-hidden="true" />
        <span
          className={styles.dial}
          aria-hidden="true"
          style={{ transform: `rotate(${angle - 135}deg)` }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={ariaLabel ?? label}
          aria-valuetext={valueText}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      </span>
      <span className={styles.meta}>
        {label}
        <span className={styles.readout}>{readout}</span>
        {detail ? <span className={styles.detail}>{detail}</span> : null}
      </span>
    </label>
  );
}
