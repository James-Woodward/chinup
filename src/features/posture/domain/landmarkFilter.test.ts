import { describe, expect, it } from 'vitest';
import { at, noise } from '../../../test/poses';
import { createLandmarkFilter } from './landmarkFilter';

/** Feed one landmark through the filter at 10 fps; returns the filtered x values. */
function run(xs: readonly number[], filter = createLandmarkFilter()) {
  return xs.map((x, i) => filter.filter([at(x, 0.5)], i * 0.1)[0]!.x);
}

function std(xs: readonly number[]) {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

describe('createLandmarkFilter (One Euro)', () => {
  it('removes most of the jitter while the person sits still', () => {
    const rand = noise(3);
    const raw = Array.from({ length: 100 }, () => 0.5 + 0.01 * rand());
    const out = run(raw).slice(20); // after settling
    expect(std(out)).toBeLessThan(std(raw.slice(20)) * 0.4);
  });

  it('follows a real movement quickly instead of lagging behind', () => {
    const raw = Array.from({ length: 30 }, (_, i) => (i < 10 ? 0.5 : 0.6));
    const out = run(raw);
    // Half a second after a 10%-of-frame move, it's at least 90% of the way there.
    expect(out[15]!).toBeGreaterThan(0.59);
  });

  it('keeps visibility as the model reported it', () => {
    const f = createLandmarkFilter();
    f.filter([at(0.5, 0.5)], 0);
    expect(f.filter([{ ...at(0.6, 0.5), visibility: 0.3 }], 0.1)[0]!.visibility).toBe(0.3);
  });

  it('starts fresh after a reset, e.g. when the person left and came back', () => {
    const f = createLandmarkFilter();
    run([0.2, 0.2, 0.2], f);
    f.reset();
    expect(f.filter([at(0.8, 0.5)], 10)[0]!.x).toBe(0.8);
  });
});
