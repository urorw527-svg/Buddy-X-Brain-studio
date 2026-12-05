export function BuddyAvatar({ state = 'ready' }: { state?: 'ready'|'listening'|'thinking'|'speaking' }) {
  return <div className={`buddy-avatar buddy-avatar-${state}`} aria-label={`BuddyX ${state}`} role="img">
    <svg viewBox="0 0 360 340" className="h-full w-full" aria-hidden="true">
      <ellipse cx="180" cy="318" rx="104" ry="9" className="avatar-shadow"/>
      <g className="avatar-body">
        <path d="M96 304 105 244Q110 213 145 210H215Q250 213 255 244L264 304Z" className="avatar-shell"/>
        <path d="M154 213V188H206V213Q180 232 154 213" className="avatar-joint"/>
        <path d="M113 239Q83 244 78 268L73 298Q83 310 98 302L111 271" className="avatar-shell"/>
        <path d="M247 239Q277 244 282 268L287 298Q277 310 262 302L249 271" className="avatar-shell"/>
        <path d="M145 235H215V276H145Z" className="avatar-inset"/>
        <circle cx="180" cy="256" r="9" className="avatar-signal"/>
        <path d="M134 290H226" className="avatar-detail"/>
      </g>
      <g className="avatar-head">
        <path d="M170 66V47" className="avatar-detail"/><circle cx="170" cy="40" r="9" className="avatar-signal"/>
        <rect x="82" y="110" width="21" height="57" rx="10" className="avatar-joint"/>
        <rect x="257" y="110" width="21" height="57" rx="10" className="avatar-joint"/>
        <rect x="96" y="68" width="168" height="136" rx="43" className="avatar-shell"/>
        <rect x="113" y="88" width="134" height="96" rx="28" className="avatar-face"/>
        <g className="avatar-eyes"><rect x="137" y="113" width="16" height="24" rx="8" className="avatar-signal"/><rect x="207" y="113" width="16" height="24" rx="8" className="avatar-signal"/></g>
        <path d="M161 150Q180 165 199 150" className="avatar-mouth"/>
        <path d="M116 164H133M227 164H244" className="avatar-cheek"/>
      </g>
    </svg>
  </div>;
}
