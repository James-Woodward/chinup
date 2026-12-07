import { describe, expect, it } from 'vitest';
import tips from '../../tips.html?raw';
import { TIPS_SECTIONS, tipsHref } from './tips';

/** Source of the components whose on-screen labels the tips quote. */
const uiSources = import.meta.glob<string>(
  [
    './App.tsx',
    '../features/settings/SettingsPanel.tsx',
    '../features/posture/ui/FeedbackBar.tsx',
    '../features/posture/ui/CalibrationGuide.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
);

/** Text of every element the page marks as an on-screen label (class="ui"). */
const quotedLabels = () => [...tips.matchAll(/class="ui"[^>]*>([^<]+)</g)].map((m) => m[1]!.trim());

describe('tips page', () => {
  it('has a section for every link the app makes', () => {
    for (const id of TIPS_SECTIONS) expect(tips).toContain(`id="${id}"`);
  });

  it('only quotes button and setting names the app really shows', () => {
    const ui = Object.values(uiSources).join();
    expect(Object.keys(uiSources)).toHaveLength(4);
    const labels = quotedLabels();
    expect(labels.length).toBeGreaterThan(5);
    for (const label of labels) expect(ui, `"${label}" is not in the app`).toContain(label);
  });

  it('links back to the app', () => {
    expect(tips).toContain('href="./"');
  });
});

describe('tipsHref', () => {
  it('points at the page, or at one section of it', () => {
    expect(tipsHref()).toBe('/tips.html');
    expect(tipsHref('habit')).toBe('/tips.html#habit');
  });
});
