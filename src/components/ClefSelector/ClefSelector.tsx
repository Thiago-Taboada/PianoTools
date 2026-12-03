import type { ClefMode } from '../../core/music/types';
import { Segmented, type SegmentedOption } from '../Segmented/Segmented';
import styles from './ClefSelector.module.css';

// Glifos en Bravura (la fuente de notación que ya carga VexFlow): U+E050 clave
// de sol, U+E062 clave de fa (SMuFL). Su tinta no está centrada en la línea
// base (medido: sol 1,1 em arriba y 0,7 em abajo; fa 0,3 em arriba y 0,65 em
// abajo), así que `shift` la baja/sube para centrarla en la caja.
const TREBLE = { char: '', shift: '0.2em' };
const BASS = { char: '', shift: '-0.175em' };

function ClefGlyphs({ glyphs }: { glyphs: (typeof TREBLE)[] }) {
  return (
    <span className={glyphs.length > 1 ? `${styles.glyphs} ${styles.pair}` : styles.glyphs}>
      {glyphs.map(({ char, shift }) => (
        <span key={char} style={{ transform: `translateY(${shift})` }}>
          {char}
        </span>
      ))}
    </span>
  );
}

const OPTIONS: SegmentedOption<ClefMode>[] = [
  { value: 'treble', label: 'Sol', title: 'Clave de sol', graphic: <ClefGlyphs glyphs={[TREBLE]} /> },
  { value: 'bass', label: 'Fa', title: 'Clave de fa', graphic: <ClefGlyphs glyphs={[BASS]} /> },
  {
    value: 'both',
    label: 'Ambas',
    title: 'Clave de sol y de fa (sistema de piano)',
    graphic: <ClefGlyphs glyphs={[TREBLE, BASS]} />,
  },
];

interface ClefSelectorProps {
  value: ClefMode;
  onChange: (value: ClefMode) => void;
  disabled?: boolean;
  /** Etiqueta del grupo (por defecto «Clave»). */
  label?: string;
  className?: string;
}

/** Selector de clave (sol / fa / ambas) con el glifo de cada clave. */
export function ClefSelector({ value, onChange, disabled, label = 'Clave', className }: ClefSelectorProps) {
  return (
    <Segmented<ClefMode>
      label={label}
      className={className}
      value={value}
      options={OPTIONS}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
