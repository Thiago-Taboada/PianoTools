import styles from './LedToggle.module.css';

interface LedToggleProps {
  label: string;
  /** Nombre completo (ayuda emergente) si `label` es abreviado. */
  title?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/**
 * Pulsador con LED para opciones que se marcan de una en una y pueden ir
 * varias a la vez (como las funciones de un sintetizador). Checkbox nativo
 * debajo: espacio para marcar, foco naranja.
 */
export function LedToggle({ label, title, checked, onChange, disabled = false }: LedToggleProps) {
  return (
    <label className={styles.toggle} title={title}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={styles.led} aria-hidden="true" />
      {label}
    </label>
  );
}
