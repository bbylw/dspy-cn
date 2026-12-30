import { Link } from "../../lib/router";

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      className="logo__mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="1.75"
        y="1.75"
        width="28.5"
        height="28.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M8 9.5h16M8 15.5h10M8 21.5h12" stroke="currentColor" strokeWidth="2" />
      <rect x="20.5" y="18.5" width="8" height="8" fill="var(--accent)" />
    </svg>
  );
}

export function Logo({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link to="/" className="logo" aria-label="DSPy 首页" onClick={onNavigate}>
      <LogoMark />
      <span className="logo__word">dspy</span>
      <span className="logo__meta">3.5</span>
    </Link>
  );
}
