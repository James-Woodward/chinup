import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { SoundId } from '../alerts';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { SettingsPanel } from './SettingsPanel';

function setup(initial: Partial<Settings> = {}) {
  const onChange = vi.fn<(next: Settings) => void>();
  const onPreviewSound = vi.fn<(id: SoundId, volume: number) => void>();
  // Holds the settings like App does, so the controlled inputs really change.
  function Harness() {
    const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS, ...initial });
    return (
      <SettingsPanel
        settings={settings}
        onChange={(next) => {
          onChange(next);
          setSettings(next);
        }}
        notifications="granted"
        onEnableNotifications={() => {}}
        onTestAlert={() => {}}
        onPreviewSound={onPreviewSound}
        onRecalibrate={() => {}}
        canRecalibrate
      />
    );
  }
  render(<Harness />);
  return { onChange, onPreviewSound };
}

describe('SettingsPanel sound controls', () => {
  it('saves the chosen sound and plays it so the user hears it', async () => {
    const { onChange, onPreviewSound } = setup({ volume: 70 });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Alert sound' }), 'Bell');
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ soundId: 'bell' }));
    expect(onPreviewSound).toHaveBeenCalledWith('bell', 70);
  });

  it('replays the current sound on Play', async () => {
    const { onPreviewSound } = setup({ soundId: 'ping', volume: 40 });
    await userEvent.click(screen.getByRole('button', { name: 'Play Ping' }));
    expect(onPreviewSound).toHaveBeenCalledWith('ping', 40);
  });

  it('changes the volume, and previews it once the slider is let go', () => {
    const { onChange, onPreviewSound } = setup();
    const slider = screen.getByRole('slider', { name: /Volume/ });
    fireEvent.change(slider, { target: { value: '80' } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ volume: 80 }));
    expect(onPreviewSound).not.toHaveBeenCalled();
    fireEvent.pointerUp(slider);
    expect(onPreviewSound).toHaveBeenCalledWith('chime', 80);
  });

  it('greys out the sound choices when sound is off', () => {
    setup({ sound: false });
    expect(screen.getByRole('combobox', { name: 'Alert sound' })).toBeDisabled();
    expect(screen.getByRole('slider', { name: /Volume/ })).toBeDisabled();
  });
});
