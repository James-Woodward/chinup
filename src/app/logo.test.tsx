import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import home from '../../index.html?raw';
import favicon from '../../public/favicon.svg?raw';
import datenschutz from '../../datenschutz.html?raw';
import impressum from '../../impressum.html?raw';
import tips from '../../tips.html?raw';
import { LogoMark, Wordmark } from './Logo';
import { LOGO_SVG } from './logoShapes';

describe('logo', () => {
  it('favicon draws the same mark as the header', () => {
    expect(favicon.trim()).toBe(LOGO_SVG.trim());
  });

  it('wordmark still reads as plain "ChinUp"', () => {
    render(
      <h1>
        <Wordmark />
      </h1>,
    );
    expect(screen.getByRole('heading', { name: 'ChinUp' })).toBeTruthy();
  });

  it('mark is decorative', () => {
    const { container } = render(<LogoMark />);
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('home page has a link preview with an absolute image URL', () => {
    expect(home).toMatch(/property="og:image"\s+content="https:\/\/getchinup\.com\/og-image\.png"/);
    expect(home).toMatch(/name="twitter:card"\s+content="summary_large_image"/);
    expect(home).toMatch(/property="og:url"\s+content="https:\/\/getchinup\.com\/"/);
  });

  it.each([
    ['home', home],
    ['tips', tips],
  ])('%s page has the phone home-screen icon', (_, html) => {
    expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
  });

  // Browsers keep tab icons for hours; bump ?v= whenever the mark changes.
  it.each([
    ['home', home],
    ['tips', tips],
    ['impressum', impressum],
    ['datenschutz', datenschutz],
  ])('%s page links the current tab icon', (_, html) => {
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2" />');
  });
});
