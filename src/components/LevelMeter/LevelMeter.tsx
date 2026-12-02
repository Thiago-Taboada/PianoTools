import styles from './LevelMeter.module.css';

interface LevelMeterProps {
  /** Etiqueta serigrafiada (p. ej. «Piano», «Vol. metrónomo»). */
  label: string;
  /** Volumen de 0 a 1. */
  value: number;
  onChange: (value: number) => void;
  /** Nombre accesible del control. */
  ariaLabel: string;
  title?: string;
  segments?: number;
  /** Clase extra para la etiqueta (anchos o alturas del contexto). */
  className?: string;
}

/**
 * Volumen como medidor de LEDs de canal (mesa de mezclas). Los LEDs son el
 * dibujo; el `<input type="range">` va encima, transparente, y recibe ratón,
 * teclado y foco.
 */
export function LevelMeter({
  label,
  value,
  onChange,
  ariaLabel,
  title,
  segments = 14,
  className,
}: LevelMeterProps) {
  const percent = Math.round(value * 100);
  const lit = Math.round(value * segments);

  return (
    <label className={className ? `${styles.level} ${className}` : styles.level} title={title}>
      <span className={styles.head}>
        {label}
        <span className={styles.value}>{percent} %</span>
      </span>
      <span className={styles.slot}>
        <span className={styles.meter}>
          {Array.from({ length: segments }, (_, index) => (
            <span
              key={index}
              className={index < lit ? `${styles.segment} ${styles.on}` : styles.segment}
              aria-hidden="true"
            />
          ))}
          <input
            type="range"
            min={0}
            max={100}
            aria-label={ariaLabel}
            value={percent}
            onChange={(event) => onChange(Number(event.target.value) / 100)}
          />
        </span>
      </span>
    </label>
  );
}
