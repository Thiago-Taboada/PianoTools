import styles from './Switch.module.css';

interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Ayuda al pasar el ratón; también amplía el nombre accesible. */
  title?: string;
  disabled?: boolean;
  className?: string;
}

/** Interruptor de panel (mismo aspecto que el del metrónomo y Modo práctica). */
export function Switch({ label, checked, onChange, title, disabled = false, className }: SwitchProps) {
  return (
    <label className={className ? `${styles.switch} ${className}` : styles.switch} title={title}>
      <input
        className={styles.input}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        aria-label={title ? `${label}: ${title}` : undefined}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={styles.track} aria-hidden="true">
        <span className={styles.thumb} />
      </span>
      <span className={styles.text}>{label}</span>
    </label>
  );
}
