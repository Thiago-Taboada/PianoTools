import { useId, type CSSProperties, type ReactNode } from 'react';
import styles from './RotarySelector.module.css';

export interface RotaryOption<T extends string> {
  value: T;
  label: string;
  title?: string;
}

interface RotarySelectorProps<T extends string> {
  /** Etiqueta serigrafiada del grupo; también su nombre accesible. */
  label: string;
  value: T;
  options: RotaryOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Lectura bajo las posiciones (p. ej. el rango de la opción activa). */
  detail?: ReactNode;
}

// Recorrido del puntero, repartido entre las posiciones: con 2 basta ±45°;
// con más, hasta ±74° (como el arco de un potenciómetro).
function sweepFor(count: number): number {
  return count <= 2 ? 90 : 148;
}

/** Ángulo (grados, 0 = arriba) de cada posición. */
function positionAngles(count: number): number[] {
  const sweep = sweepFor(count);
  return Array.from({ length: count }, (_, index) =>
    count > 1 ? -sweep / 2 + (sweep * index) / (count - 1) : 0,
  );
}

/** Marcas finas en cada posición, como conic-gradient (desde arriba, horario). */
function tickMarks(angles: number[]): string {
  const tick = 'rgba(255, 255, 255, 0.22)';
  const stops = angles
    .map((angle) => (angle + 360) % 360)
    .sort((a, b) => a - b)
    .map((at) => `transparent ${at - 1}deg, ${tick} ${at - 1}deg ${at + 1}deg, transparent ${at + 1}deg`);
  return `conic-gradient(${stops.join(', ')})`;
}

/**
 * Selector rotativo de pocas posiciones, como el de un sintetizador: una
 * perilla cuyo puntero naranja señala la opción, con pilotos al lado. Los
 * pilotos son radios nativos (teclado, foco, lectores); la perilla, al hacer
 * clic, pasa a la siguiente posición (atajo de ratón).
 */
export function RotarySelector<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  detail,
}: RotarySelectorProps<T>) {
  const name = useId();
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const angles = positionAngles(options.length);
  const ticks = { '--ticks': tickMarks(angles) } as CSSProperties;

  return (
    <div
      className={styles.rotary}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
    >
      <button
        type="button"
        className={styles.knob}
        style={ticks}
        // Atajo de ratón: los pilotos ya llevan la semántica y el teclado.
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onClick={() => onChange(options[(index + 1) % options.length].value)}
      >
        <span className={styles.cap} />
        <span className={styles.dial} style={{ transform: `rotate(${angles[index]}deg)` }} />
      </button>
      <span className={styles.meta}>
        {label}
        <span className={styles.options}>
          {options.map((option) => (
            <label key={option.value} className={styles.option} title={option.title}>
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={option.value === value}
                disabled={disabled}
                onChange={() => onChange(option.value)}
              />
              {option.label}
            </label>
          ))}
        </span>
        {detail ? <span className={styles.detail}>{detail}</span> : null}
      </span>
    </div>
  );
}
