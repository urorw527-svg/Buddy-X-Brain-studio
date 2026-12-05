import type { BuddyAvatarState } from "@/contexts/LiveVoiceContext";

export function BuddyLogo({
  state = "ready",
  size = 40,
  className = "",
}: {
  state?: BuddyAvatarState;
  size?: number;
  className?: string;
}) {
  const active = state === "speaking" || state === "listening" || state === "thinking";
  return (
    <div
      className={`buddy-logo buddy-logo-${state} relative inline-flex shrink-0 items-center justify-center rounded-2xl ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {active && <span className="buddy-logo-ring" />}
      <svg viewBox="0 0 64 64" className="relative z-10 h-full w-full">
        <defs>
          <linearGradient id="buddyLogoHalo" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="oklch(0.72 0.18 220)" stopOpacity="0.85" />
          </linearGradient>
          <radialGradient id="buddyLogoGlow" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="34" r="29" fill="url(#buddyLogoGlow)" />
        <rect
          x="8"
          y="13"
          width="48"
          height="40"
          rx="15"
          className="fill-card"
          stroke="url(#buddyLogoHalo)"
          strokeWidth="2.6"
        />
        <line
          x1="32"
          y1="6"
          x2="32"
          y2="13"
          stroke="url(#buddyLogoHalo)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="32" cy="5.5" r="3.4" className="buddy-logo-beacon fill-primary" />
        <rect x="4" y="25" width="4" height="14" rx="2" fill="url(#buddyLogoHalo)" />
        <rect x="56" y="25" width="4" height="14" rx="2" fill="url(#buddyLogoHalo)" />
        <rect x="14" y="19.5" width="36" height="26" rx="10" className="fill-background/95" />
        <g className="buddy-logo-eyes">
          <rect x="20.5" y="25.5" width="6.5" height="9.5" rx="3.25" className="fill-primary" />
          <rect x="37" y="25.5" width="6.5" height="9.5" rx="3.25" className="fill-primary" />
        </g>
        {state === "speaking" ? (
          <ellipse cx="32" cy="39.5" rx="5.8" ry="3.2" className="buddy-logo-mouth fill-primary" />
        ) : (
          <path
            d="M25.5 39Q32 43 38.5 39"
            fill="none"
            className="stroke-primary"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
  );
}
