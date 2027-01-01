const BACK = "M 690 -90 C 860 50, 1040 170, 1190 262 S 1400 380, 1540 404";
const FRONT = "M 560 470 C 760 452, 880 318, 1060 262 S 1350 150, 1530 -60";

/** The homepage's two silk ribbons, drawn flat for the pages without 3D. They take the colours of the page. */
export default function Ribbons() {
  return (
    <svg className="ribbons" viewBox="0 0 1440 380" preserveAspectRatio="xMaxYMid slice" aria-hidden focusable="false">
      <defs>
        <linearGradient id="silk-back" x1="0" x2="1">
          <stop offset="0" stopColor="var(--rib-2)" />
          <stop offset="0.45" stopColor="color-mix(in srgb, var(--rib-2) 80%, white)" />
          <stop offset="1" stopColor="var(--rib-2)" />
        </linearGradient>
        <linearGradient id="silk-front" x1="0" x2="1">
          <stop offset="0" stopColor="color-mix(in srgb, var(--rib-1) 70%, var(--fill))" />
          <stop offset="0.35" stopColor="var(--rib-1)" />
          <stop offset="0.62" stopColor="color-mix(in srgb, var(--rib-1) 62%, var(--fill))" />
          <stop offset="1" stopColor="var(--rib-1)" />
        </linearGradient>
      </defs>
      <g fill="none">
        <path d={BACK} stroke="color-mix(in srgb, var(--rib-2) 65%, white)" strokeWidth="92" />
        <path d={BACK} stroke="url(#silk-back)" strokeWidth="87" />
        <path d={FRONT} stroke="color-mix(in srgb, var(--rib-1) 55%, white)" strokeWidth="118" />
        <path d={FRONT} stroke="url(#silk-front)" strokeWidth="112" />
        <path d={FRONT} stroke="white" strokeOpacity="0.1" strokeWidth="42" />
      </g>
    </svg>
  );
}
