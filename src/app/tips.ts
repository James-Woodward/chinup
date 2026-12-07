/** Sections of tips.html, in page order. The tests check each one exists on the page. */
export const TIPS_SECTIONS = [
  'false-alerts',
  'missed-slouch',
  'detection',
  'calibration',
  'laptop',
  'habit',
] as const;

export type TipsSection = (typeof TIPS_SECTIONS)[number];

/** Link to the Tips page, or straight to one section of it. */
export const tipsHref = (section?: TipsSection) =>
  `${import.meta.env.BASE_URL}tips.html${section ? `#${section}` : ''}`;
