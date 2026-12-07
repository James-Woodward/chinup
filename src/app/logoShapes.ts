/**
 * The ChinUp mark, defined once: an indigo square, a lifted chevron, a green
 * head and white shoulders. The header, the favicon and the PNG script
 * (scripts/render-brand-images.mjs) all draw from here.
 */
export const LOGO = {
  size: 64,
  radius: 14,
  indigo: '#4f46e5',
  green: '#4ade80',
  white: '#fff',
  chevron: 'M24 16l8-7 8 7',
  head: { cx: 32, cy: 29, r: 8.5 },
  shoulders: 'M14 56c0-10 8-15.5 18-15.5S50 46 50 56z',
} as const;

/** Standalone SVG markup. `rounded: false` gives a full square for app icons. */
export function logoSvg({ rounded = true }: { rounded?: boolean } = {}): string {
  const { size, radius, indigo, green, white, chevron, head, shoulders } = LOGO;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    `  <rect width="${size}" height="${size}" rx="${rounded ? radius : 0}" fill="${indigo}"/>`,
    `  <path d="${chevron}" fill="none" stroke="${white}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    `  <circle cx="${head.cx}" cy="${head.cy}" r="${head.r}" fill="${green}"/>`,
    `  <path d="${shoulders}" fill="${white}"/>`,
    `</svg>`,
    '',
  ].join('\n');
}

export const LOGO_SVG = logoSvg();
