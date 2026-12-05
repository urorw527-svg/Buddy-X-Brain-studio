import type { BuddyAvatarState } from "@/contexts/LiveVoiceContext";

const WEIGHTS = [0.45, 0.78, 1, 0.72, 0.5];

export function VoiceWave({
  state,
  level = 0,
  compact = false,
}: {
  state: BuddyAvatarState;
  level?: number;
  compact?: boolean;
}) {
  const active = state === "speaking" || state === "listening" || state === "thinking";
  const effectiveLevel =
    state === "speaking"
      ? Math.max(0.35, level)
      : state === "listening"
        ? Math.max(0.14, level)
        : state === "thinking"
          ? 0.25
          : 0.06;

  return (
    <div
      className={`flex items-center justify-center ${compact ? "h-5 gap-1" : "h-7 gap-1.5"}`}
      aria-hidden="true"
    >
      {WEIGHTS.map((weight, index) => {
        const pct = Math.round(Math.min(100, Math.max(18, effectiveLevel * weight * 100)));
        return (
          <span
            key={index}
            className={`rounded-full transition-all duration-150 ${compact ? "w-1" : "w-1.5"} ${
              state === "speaking"
                ? "bg-primary shadow-[0_0_8px_color-mix(in_oklab,var(--primary)_60%,transparent)]"
                : active
                  ? "bg-primary/80"
                  : "bg-muted-foreground/35"
            }`}
            style={{ height: `${pct}%` }}
          />
        );
      })}
    </div>
  );
}
