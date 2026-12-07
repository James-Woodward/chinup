import { LOGO } from './logoShapes';

/** The ChinUp mark, inline so it stays crisp at any size. Decorative: the name sits beside it. */
export function LogoMark() {
  const { size, radius, indigo, green, white, chevron, head, shoulders } = LOGO;
  return (
    <svg className="logo" viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
      <rect width={size} height={size} rx={radius} fill={indigo} />
      <path
        d={chevron}
        fill="none"
        stroke={white}
        strokeWidth={4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={head.cx} cy={head.cy} r={head.r} fill={green} />
      <path d={shoulders} fill={white} />
    </svg>
  );
}

/** "ChinUp" with a green dot over the i. Assistive tech reads the plain name. */
export function Wordmark() {
  return (
    <>
      <span aria-hidden="true">
        Ch<span className="wordmark__i">ı</span>nUp
      </span>
      <span className="sr-only">ChinUp</span>
    </>
  );
}
