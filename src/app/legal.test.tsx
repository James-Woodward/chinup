import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import datenschutz from '../../datenschutz.html?raw';
import impressum from '../../impressum.html?raw';
import { MODELS } from '../features/posture/data/poseDetector';
import { Footer } from './Footer';

describe('Footer', () => {
  it('links to the Tips page in a new tab, so monitoring continues', () => {
    render(<Footer />);
    const tips = screen.getByRole('link', { name: 'Tips' });
    expect(tips).toHaveAttribute('href', '/tips.html');
    expect(tips).toHaveAttribute('target', '_blank');
  });

  it('links to the Impressum and the privacy policy', () => {
    render(<Footer />);
    expect(screen.getByRole('link', { name: 'Impressum' })).toHaveAttribute(
      'href',
      '/impressum.html',
    );
    expect(screen.getByRole('link', { name: /Datenschutz/ })).toHaveAttribute(
      'href',
      '/datenschutz.html',
    );
  });
});

describe('legal pages', () => {
  it('link back to the app and to each other', () => {
    for (const page of [impressum, datenschutz]) expect(page).toContain('href="./"');
    expect(impressum).toContain('href="datenschutz.html"');
    expect(datenschutz).toContain('href="impressum.html"');
  });

  it('the privacy policy names every server the app downloads from', () => {
    expect(datenschutz).toContain(new URL(MODELS).host);
  });

  it('the privacy policy names what is saved in the browser', () => {
    expect(datenschutz).toContain('anti-sloucher:calibration:v2');
    expect(datenschutz).toContain('anti-sloucher:settings:v1');
  });

  // Deploys run the tests, so this keeps placeholder text off the live site.
  it('have the owner’s details filled in', () => {
    for (const page of [impressum, datenschutz]) expect(page).not.toMatch(/\[\[.+?\]\]/);
  });
});
