/** How to sit, per setup. Numbered to match the callouts in SetupIllustration. */
const DESK_TIPS = [
  'Ears over your shoulders, chin slightly tucked.',
  'Back against the chair.',
  'Elbows close to your body, bent about 90°.',
  'Feet flat, knees about level with your hips.',
  'Screen an arm’s length away, its top at or just below eye level.',
] as const;

const LAPTOP_TIPS = [
  'Ears over your shoulders, chin slightly tucked.',
  'Back against the chair.',
  'A separate keyboard if you can, elbows bent about 90°.',
  'Feet flat, knees about level with your hips.',
  'Laptop raised (a stand or books): screen top near eye level, camera sees your head and shoulders.',
] as const;

export const SETUP_TIPS = { desk: DESK_TIPS, laptop: LAPTOP_TIPS } as const;
