import type { BotGender } from "@/lib/workspace";

export function BuddyAvatar({
  state = "ready",
  gender = "neutral",
  className = "",
}: {
  state?: "ready" | "listening" | "thinking" | "speaking";
  gender?: BotGender;
  className?: string;
}) {
  const shoulderLeft = gender === "male" ? 86 : gender === "female" ? 104 : 96;
  const shoulderRight = gender === "male" ? 274 : gender === "female" ? 256 : 264;
  const eyeRx = gender === "female" ? 9 : 7;

  return (
    <div
      className={`buddy-avatar buddy-avatar-${state} buddy-avatar-${gender} ${className}`.trim()}
      aria-label={`BuddyX ${state}`}
      role="img"
    >
      <svg viewBox="0 0 360 340" className="h-full w-full" aria-hidden="true">
        <ellipse cx="180" cy="322" rx="104" ry="9" className="avatar-shadow" />
        <g className="avatar-body">
          <path
            d={`M${shoulderLeft} 306 ${shoulderLeft + 9} 242Q114 210 146 208H214Q246 210 ${shoulderRight - 9} 242L${shoulderRight} 306Z`}
            className="avatar-shell"
          />
          <path d="M156 210V186H204V210Q180 228 156 210" className="avatar-joint" />
          <g className="avatar-arm-left">
            <path
              d={`M${shoulderLeft + 15} 234Q78 242 74 268L70 298Q80 310 96 302L110 268`}
              className="avatar-shell"
            />
            <circle cx="82" cy="296" r="8" className="avatar-joint" />
          </g>
          <g className="avatar-arm-right">
            <path
              d={`M${shoulderRight - 15} 234Q282 242 286 268L290 298Q280 310 264 302L250 268`}
              className="avatar-shell"
            />
            <circle cx="278" cy="296" r="8" className="avatar-joint" />
          </g>
          <path d="M148 234H212V276H148Z" className="avatar-inset" rx="10" />
          <circle cx="180" cy="255" r="11" className="avatar-signal" />
          <circle cx="180" cy="255" r="16" fill="none" className="avatar-cheek" />
          <path d="M134 290H226" className="avatar-detail" />
        </g>

        <g className="avatar-head">
          <path d="M180 64V44" className="avatar-detail" />
          <circle cx="180" cy="38" r="8" className="avatar-signal" />
          {gender === "female" && (
            <>
              <path d="M100 102Q84 128 90 176" className="avatar-detail" />
              <path d="M260 102Q276 128 270 176" className="avatar-detail" />
            </>
          )}
          {gender === "male" && (
            <>
              <rect x="80" y="108" width="20" height="58" rx="6" className="avatar-joint" />
              <rect x="260" y="108" width="20" height="58" rx="6" className="avatar-joint" />
            </>
          )}
          {gender === "neutral" && (
            <>
              <rect x="82" y="110" width="18" height="54" rx="9" className="avatar-joint" />
              <rect x="260" y="110" width="18" height="54" rx="9" className="avatar-joint" />
            </>
          )}

          <rect x="98" y="66" width="164" height="134" rx="44" className="avatar-shell" />
          <rect x="114" y="84" width="132" height="98" rx="28" className="avatar-face" />

          <g className="avatar-brows">
            <path d="M132 103Q145 98 156 103" className="avatar-brow" />
            <path d="M204 103Q215 98 228 103" className="avatar-brow" />
          </g>

          <g className="avatar-eyes">
            <rect x="135" y="112" width="18" height="24" rx={eyeRx} className="avatar-signal" />
            <rect x="207" y="112" width="18" height="24" rx={eyeRx} className="avatar-signal" />
            {gender === "female" && (
              <>
                <path d="M133 116L127 111" className="avatar-brow" />
                <path d="M227 116L233 111" className="avatar-brow" />
              </>
            )}
          </g>

          {state === "speaking" ? (
            <ellipse cx="180" cy="154" rx="16" ry="9" className="avatar-mouth-speaking" />
          ) : (
            <path d="M161 151Q180 165 199 151" className="avatar-mouth" />
          )}
          <path d="M118 162H134M226 162H242" className="avatar-cheek" />
        </g>
      </svg>
    </div>
  );
}
