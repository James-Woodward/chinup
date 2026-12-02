import { type NotificationState, SOUND_IDS, SOUNDS, type SoundId } from '../alerts';
import type { Settings } from './settings';

interface Props {
  settings: Settings;
  onChange: (next: Settings) => void;
  notifications: NotificationState;
  onEnableNotifications: () => void;
  onTestAlert: () => void;
  /** Play a sound at a volume, so the user hears what they're choosing. */
  onPreviewSound: (id: SoundId, volume: number) => void;
  onRecalibrate: () => void;
  canRecalibrate: boolean;
}

export function SettingsPanel({
  settings,
  onChange,
  notifications,
  onEnableNotifications,
  onTestAlert,
  onPreviewSound,
  onRecalibrate,
  canRecalibrate,
}: Props) {
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    onChange({ ...settings, [key]: value });
  return (
    <section className="card settings" aria-labelledby="settings-title">
      <h2 id="settings-title">Settings</h2>

      <label className="field">
        <span>
          Alert after <strong>{settings.alertDelaySec}s</strong> of slouching
        </span>
        <input
          type="range"
          min={1}
          max={60}
          value={settings.alertDelaySec}
          onChange={(e) => set('alertDelaySec', Number(e.target.value))}
        />
      </label>

      <label className="field">
        <span>
          Sensitivity <strong>{settings.sensitivity.toFixed(1)}×</strong>
        </span>
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.1}
          value={settings.sensitivity}
          onChange={(e) => set('sensitivity', Number(e.target.value))}
        />
      </label>

      <fieldset className="sound">
        <legend className="toggle">
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.sound}
              onChange={(e) => set('sound', e.target.checked)}
            />{' '}
            Sound
          </label>
        </legend>
        <div className="sound__pick">
          <select
            aria-label="Alert sound"
            value={settings.soundId}
            disabled={!settings.sound}
            onChange={(e) => {
              const id = e.target.value as SoundId;
              set('soundId', id);
              onPreviewSound(id, settings.volume);
            }}
          >
            {SOUND_IDS.map((id) => (
              <option key={id} value={id}>
                {SOUNDS[id].label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!settings.sound}
            onClick={() => onPreviewSound(settings.soundId, settings.volume)}
            aria-label={`Play ${SOUNDS[settings.soundId].label}`}
          >
            ▶ Play
          </button>
        </div>
        <label className="field sound__volume">
          <span>
            Volume <strong>{settings.volume}%</strong>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.volume}
            disabled={!settings.sound}
            onChange={(e) => set('volume', Number(e.target.value))}
            // Preview once the slider is let go, not on every step while dragging.
            onPointerUp={(e) => onPreviewSound(settings.soundId, Number(e.currentTarget.value))}
            onKeyUp={(e) => onPreviewSound(settings.soundId, Number(e.currentTarget.value))}
          />
        </label>
      </fieldset>

      <div className="settings__row">
        {notifications === 'granted' ? (
          <span className="hint">✓ Desktop notifications on</span>
        ) : notifications === 'denied' ? (
          <span className="hint">Notifications are blocked in your browser settings.</span>
        ) : notifications === 'unsupported' ? (
          <span className="hint">This browser can’t show notifications.</span>
        ) : (
          <button onClick={onEnableNotifications}>Enable desktop notifications</button>
        )}
        <button onClick={onTestAlert}>Test alert</button>
      </div>

      <div className="settings__row">
        <button onClick={onRecalibrate} disabled={!canRecalibrate}>
          Recalibrate
        </button>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.developer}
            onChange={(e) => set('developer', e.target.checked)}
          />{' '}
          Developer view
        </label>
      </div>
      <p className="hint">Moved your camera or chair? Recalibrate so it learns the new setup.</p>
    </section>
  );
}
