import type { MidiConnectionStatus, MidiDeviceOption } from '../../core/midi/types';
import { Select } from '../Select/Select';
import styles from './MidiStatus.module.css';

const STATUS_LABEL: Record<MidiConnectionStatus, string> = {
  connected: 'MIDI conectado',
  disconnected: 'MIDI desconectado',
  'permission-pending': 'Permiso MIDI pendiente',
  unsupported: 'MIDI no compatible',
  error: 'MIDI sin acceso',
};

interface MidiStatusProps {
  status: MidiConnectionStatus;
  devices: MidiDeviceOption[];
  selectedDeviceId: string | null;
  errorMessage: string | null;
  onSelectDevice: (deviceId: string) => void;
  onRetry: () => void;
}

export function MidiStatus({
  status,
  devices,
  selectedDeviceId,
  errorMessage,
  onSelectDevice,
  onRetry,
}: MidiStatusProps) {
  return (
    <div className={styles.row}>
      <span className={`${styles.badge} ${styles[status] ?? ''}`}>
        <span className={styles.dot} />
        {STATUS_LABEL[status]}
      </span>
      {devices.length > 0 ? (
        <div className={styles.selectWrap}>
          <Select<string>
            value={selectedDeviceId ?? ''}
            onChange={onSelectDevice}
            aria-label="Dispositivo MIDI de entrada"
            options={devices.map((device) => ({
              value: device.id,
              label: device.name,
            }))}
          />
        </div>
      ) : null}
      {errorMessage ? <span className={styles.message}>{errorMessage}</span> : null}
      {status === 'error' ? (
        <button type="button" className={styles.retry} onClick={onRetry}>
          Reintentar
        </button>
      ) : null}
    </div>
  );
}
