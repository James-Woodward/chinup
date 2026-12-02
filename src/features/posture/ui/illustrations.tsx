/**
 * Original posture illustrations, drawn as SVG so they're crisp at any size and follow the
 * light/dark theme (colours come from CSS variables in global.css).
 * All scenes share one coordinate system: a person seen from the side, facing right.
 */

/** Numbered marker on an illustration, matching the numbered tips next to it. */
function Callout({ n, x, y, to }: { n: number; x: number; y: number; to: [number, number] }) {
  return (
    <g className="ill__callout">
      <line x1={x} y1={y} x2={to[0]} y2={to[1]} />
      <circle cx={x} cy={y} r={9} />
      <text x={x} y={y + 4} textAnchor="middle">
        {n}
      </text>
    </g>
  );
}

function Chair() {
  return (
    <g className="ill__furniture">
      <path d="M62 92 L66 150 L128 150" />
      <path d="M97 150 V214 M70 214 H124" />
      <circle cx={72} cy={218} r={4} />
      <circle cx={122} cy={218} r={4} />
    </g>
  );
}

function Desk() {
  return (
    <g className="ill__furniture">
      <path d="M126 124 H334 M322 124 V214" />
      <rect className="ill__fill" x={126} y={117} width={36} height={5} rx={1.5} />
    </g>
  );
}

type PersonPose = 'good' | 'slouch';

/** The seated person. Good: ears over shoulders, back on the chair. Slouch: rounded, head forward. */
function Person({ pose }: { pose: PersonPose }) {
  const good = pose === 'good';
  return (
    <g className={`ill__person ill__person--${pose}`}>
      {/* legs: knees about level with hips, feet flat */}
      <path d="M84 146 L146 148 L148 208 L172 211" />
      {good ? (
        <>
          <path d="M84 144 C80 118 82 98 88 84" />
          <path d="M88 88 L96 122 L138 118" />
          <circle className="ill__fill" cx={94} cy={58} r={14} />
        </>
      ) : (
        <>
          <path d="M90 144 C96 122 104 104 118 94" />
          <path d="M118 98 L122 128 L146 120" />
          <circle className="ill__fill" cx={140} cy={80} r={14} />
        </>
      )}
    </g>
  );
}

function Monitor() {
  return (
    <g className="ill__furniture">
      <rect className="ill__fill" x={262} y={50} width={8} height={56} rx={2} />
      <path d="M266 106 V119 M250 120 H282" />
    </g>
  );
}

/** Laptop raised on a stand: hinge at the back, screen top at eye level. */
function RaisedLaptop() {
  return (
    <g className="ill__furniture">
      <path className="ill__fill-soft" d="M232 122 L288 122 L288 94 Z" />
      <path d="M238 112 L284 92" />
      <path d="M284 92 L276 48" />
      <circle className="ill__camera" cx={276} cy={51} r={3} />
    </g>
  );
}

/** Annotated "how to sit" scene. The numbers match SETUP_TIPS (setupTips.ts). */
export function SetupIllustration({ setup }: { setup: 'desk' | 'laptop' }) {
  const laptop = setup === 'laptop';
  return (
    <svg
      className="ill"
      viewBox="20 14 330 214"
      role="img"
      aria-label={
        laptop
          ? 'Sitting upright at a desk with the laptop raised on a stand and a separate keyboard'
          : 'Sitting upright at a desk, the monitor an arm’s length away with its top at eye level'
      }
    >
      <Chair />
      <Desk />
      {laptop ? <RaisedLaptop /> : <Monitor />}
      {laptop ? (
        // What the laptop camera should see: head and shoulders.
        <path className="ill__guide" d="M273 51 L112 34 M273 51 L112 108" />
      ) : (
        <>
          <path className="ill__guide" d="M106 57 L260 66" />
          <path className="ill__guide ill__guide--arrow" d="M104 30 H260" />
          <text className="ill__label" x={182} y={25} textAnchor="middle">
            about an arm’s length
          </text>
        </>
      )}
      <Person pose="good" />
      <Callout n={1} x={56} y={58} to={[80, 62]} />
      <Callout n={2} x={38} y={122} to={[62, 122]} />
      <Callout n={3} x={180} y={98} to={[140, 116]} />
      <Callout n={4} x={196} y={200} to={[172, 209]} />
      {laptop ? (
        <Callout n={5} x={312} y={70} to={[282, 72]} />
      ) : (
        <Callout n={5} x={300} y={58} to={[272, 60]} />
      )}
    </svg>
  );
}

export type StepPose = 'good' | 'work' | 'slouch';

const STEP_LABEL: Record<StepPose, string> = {
  good: 'Sitting upright, back against the chair, head over the shoulders',
  work: 'Working at the keyboard in your normal way',
  slouch: 'Slouching: rounded back, head pushed forward toward the screen',
};

/** Small picture for each calibration step. */
export function StepIllustration({ pose }: { pose: StepPose }) {
  return (
    <svg className="ill ill--step" viewBox="30 30 200 196" role="img" aria-label={STEP_LABEL[pose]}>
      <Chair />
      <Desk />
      <Person pose={pose === 'slouch' ? 'slouch' : 'good'} />
      {pose === 'work' && (
        // Little motion marks: typing and glancing around.
        <path className="ill__motion" d="M146 104 l6 -6 M156 108 l8 -4 M112 40 q8 -8 16 0" />
      )}
      {pose === 'slouch' && <path className="ill__motion" d="M160 74 l14 0 m-5 -5 l5 5 l-5 5" />}
    </svg>
  );
}
