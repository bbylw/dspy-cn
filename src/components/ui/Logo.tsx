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
        strokeWidth="1.6"
      />
      <path
        d="M11.5 10.5h5.5v5.5h5.5v5.5h-5.5v-5.5h-5.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <rect x="8.5" y="7.5" width="6" height="6" fill="currentColor" />
      <rect x="13.5" y="13" width="5" height="5" fill="var(--accent)" />
      <rect x="18.5" y="18.5" width="6" height="6" fill="currentColor" />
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
