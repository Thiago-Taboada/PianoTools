import { useId, type ReactNode } from 'react';
import styles from './Segmented.module.css';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Ayuda al pasar el ratón (p. ej. la etiqueta larga). */
  title?: string;
  /** Dibujo opcional encima de la etiqueta (glifo, mini gráfico). */
  graphic?: ReactNode;
}

interface SegmentedProps<T extends string> {
  /** Etiqueta serigrafiada del grupo; también su nombre accesible. */
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Etiquetas en Chivo Mono (números). */
  mono?: boolean;
  /** Oculta la etiqueta a la vista (sigue siendo el nombre accesible). */
  hideLabel?: boolean;
  className?: string;
}

/**
 * Selector de una opción entre pocas, como los de un panel de equipo: un
 * hueco con las posiciones y la activa encendida (naranja) sobre un pulsador.
 * Radios nativos debajo: flechas del teclado, foco y lectores de pantalla.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  mono = false,
  hideLabel = false,
  className,
}: SegmentedProps<T>) {
  const name = useId();
  return (
    <div
      className={className ? `${styles.group} ${className}` : styles.group}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
    >
      {hideLabel ? null : label}
      <span className={styles.track}>
        {options.map((option) => (
          <label
            key={option.value}
            className={`${styles.option} ${option.graphic ? styles.withGraphic : ''}`}
            title={option.title}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={disabled}
              onChange={() => onChange(option.value)}
            />
            {option.graphic ? (
              <span className={styles.graphic} aria-hidden="true">
                {option.graphic}
              </span>
            ) : null}
            <span className={mono ? `${styles.name} ${styles.mono}` : styles.name}>
              {option.label}
            </span>
          </label>
        ))}
      </span>
    </div>
  );
}
