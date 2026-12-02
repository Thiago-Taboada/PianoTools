import { DEFAULT_KEY_RANGE, keyRects } from './keyLayout';
import styles from './PianoKeyboard.module.css';

const MIDDLE_C = 60;

interface PianoKeyboardProps {
  pressedPitches: number[];
  targetPitches?: number[];
  fingerings?: Record<number, number>;
  /** Primera y última tecla (MIDI); `start` debe ser blanca. Por defecto Do3–Do6. */
  start?: number;
  end?: number;
}

export function PianoKeyboard({
  pressedPitches,
  targetPitches,
  fingerings,
  start = DEFAULT_KEY_RANGE.start,
  end = DEFAULT_KEY_RANGE.end,
}: PianoKeyboardProps) {
  const pressed = new Set(pressedPitches);
  const targets = new Set(targetPitches ?? []);
  const fingers = fingerings ?? {};
  const rects = keyRects(start, end);
  const whiteKeys = rects.filter((rect) => !rect.black);
  const blackKeys = rects.filter((rect) => rect.black);
  const center = (rect: { left: number; width: number }) =>
    `${rect.left + rect.width / 2}%`;

  return (
    <div className={styles.keyboard} aria-hidden="true">
      {whiteKeys.map(({ pitch }) => {
        const classes = [
          styles.white,
          pressed.has(pitch) ? styles.whiteActive : '',
          targets.has(pitch) ? styles.whiteTarget : '',
        ]
          .filter(Boolean)
          .join(' ');
        return <div key={pitch} className={classes} />;
      })}
      {whiteKeys.map((rect) =>
        rect.pitch === MIDDLE_C ? (
          <span
            key="watermark-c4"
            className={styles.watermark}
            style={{ left: center(rect) }}
            aria-hidden="true"
          >
            Do4
          </span>
        ) : null,
      )}
      {whiteKeys.map((rect) =>
        targets.has(rect.pitch) && fingers[rect.pitch] != null ? (
          <span
            key={`finger-${rect.pitch}`}
            className={styles.finger}
            style={{ left: center(rect) }}
          >
            {fingers[rect.pitch]}
          </span>
        ) : null,
      )}
      {blackKeys.map(({ pitch, left, width }) => {
        const isTarget = targets.has(pitch);
        const classes = [
          styles.black,
          pressed.has(pitch) ? styles.blackActive : '',
          isTarget ? styles.blackTarget : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div
            key={pitch}
            className={classes}
            style={{ left: `${left}%`, width: `${width}%` }}
          >
            {isTarget && fingers[pitch] != null ? (
              <span className={styles.fingerBlack}>{fingers[pitch]}</span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
