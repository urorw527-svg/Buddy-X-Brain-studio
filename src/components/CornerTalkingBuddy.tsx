import { useState } from "react";
import {
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Music,
  Pause,
  PhoneOff,
  Play,
  X,
} from "lucide-react";
import { useBuddyVoice } from "@/contexts/LiveVoiceContext";
import { BuddyAvatar } from "./BuddyAvatar";
import { MediaPlayer } from "./MediaPlayer";
import { VoiceWave } from "./VoiceWave";
import { Button } from "@/components/ui/button";

export function CornerTalkingBuddy() {
  const {
    voice,
    wake,
    captions,
    draft,
    setDraft,
    thinking,
    ttsSpeaking,
    paused,
    activeMedia,
    setActiveMedia,
    avatarState,
    avatarGender,
    canStart,
    isLiveActive,
    fullViewVisible,
    stopVoice,
    pauseVoice,
    resumeVoice,
    dismissPaused,
    reviewDraft,
    openFullVoice,
  } = useBuddyVoice();
  const [collapsed, setCollapsed] = useState(false);

  const showTalkingCard =
    !fullViewVisible && (isLiveActive || paused || Boolean(draft) || Boolean(voice.error));
  const showMediaCard = Boolean(activeMedia);
  if (!showTalkingCard && !showMediaCard) return null;

  const lastCaption = captions.at(-1);
  const statusLabel = voice.speaking
    ? "BuddyX is talking"
    : ttsSpeaking
      ? "Reading aloud"
      : paused
        ? "BuddyX paused"
        : thinking
          ? "Thinking…"
          : voice.status === "connecting"
            ? "Connecting voice…"
            : voice.status === "stopping"
              ? "Ending voice…"
              : voice.status === "connected"
                ? voice.muted
                  ? "Muted"
                  : "Listening to you"
                : wake.status === "listening"
                  ? "Listening for Hey BuddyX"
                  : draft
                    ? "Prepared command"
                    : "Voice paused";

  if (collapsed && showTalkingCard) {
    return (
      <div className="buddy-panel-enter fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-2xl border border-primary/35 bg-card/95 p-2 shadow-glow backdrop-blur-xl">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-accent/50"
          aria-label="Expand BuddyX corner talking view"
        >
          <div className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-background/60 p-0.5">
            <BuddyAvatar state={avatarState} gender={avatarGender} className="!h-full !w-full" />
          </div>
          <div className="pr-1">
            <p className="text-xs font-semibold text-foreground">{statusLabel}</p>
            <div className="mt-1 flex items-center gap-2">
              <VoiceWave state={avatarState} level={voice.audioLevel} compact />
            </div>
          </div>
        </button>
        {paused ? (
          <Button
            size="sm"
            className="h-8 shrink-0 px-2.5 text-xs"
            aria-label="Resume BuddyX"
            onClick={resumeVoice}
          >
            <Play className="size-3.5" /> Resume
          </Button>
        ) : (
          !canStart && (
            <Button
              size="icon"
              variant="destructive"
              className="size-8 shrink-0"
              aria-label="End voice"
              onClick={stopVoice}
            >
              <PhoneOff className="size-4" />
            </Button>
          )
        )}
      </div>
    );
  }

  return (
    <aside
      aria-label="BuddyX talking corner"
      className="buddy-panel-enter fixed right-4 bottom-4 z-50 w-[min(360px,calc(100vw-2rem))] space-y-3 rounded-2xl border border-primary/30 bg-card/95 p-3.5 text-card-foreground shadow-glow backdrop-blur-xl"
    >
      {showTalkingCard && (
        <div>
          <div className="flex items-start gap-3">
            <div className="relative flex size-16 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-background/70 p-1">
              <BuddyAvatar state={avatarState} gender={avatarGender} className="!h-full !w-full" />
              <span
                className={`absolute -top-1 -right-1 size-2.5 rounded-full ring-2 ring-card ${
                  avatarState === "speaking"
                    ? "bg-primary animate-ping"
                    : isLiveActive
                      ? "bg-primary"
                      : "bg-muted-foreground"
                }`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-semibold text-primary">{statusLabel}</span>
                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    title="Expand talking view"
                    aria-label="Expand talking view"
                    onClick={openFullVoice}
                  >
                    <Maximize2 className="size-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    title="Minimize corner buddy"
                    aria-label="Minimize corner buddy"
                    onClick={() => setCollapsed(true)}
                  >
                    <Minimize2 className="size-3.5" />
                  </Button>
                  {canStart && !isLiveActive && (paused || draft) && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label="Dismiss corner buddy"
                      onClick={() => {
                        dismissPaused();
                        setDraft(null);
                      }}
                    >
                      <X className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="mt-1.5 flex items-center gap-2">
                <VoiceWave state={avatarState} level={voice.audioLevel} compact />
              </div>

              {lastCaption && (
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {lastCaption.role === "user" ? "You: " : "BuddyX: "}
                  </span>
                  {lastCaption.text}
                </p>
              )}
            </div>
          </div>

          {voice.error && (
            <p
              role="alert"
              className="mt-2 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
            >
              {voice.error}
            </p>
          )}

          {draft && (
            <div className="mt-2.5 rounded-xl border border-border bg-background/70 p-2.5">
              <p className="text-[11px] font-semibold text-primary">Prepared command</p>
              <p className="mt-0.5 line-clamp-2 text-xs text-foreground">{draft}</p>
              <div className="mt-2 flex gap-1.5">
                <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => reviewDraft(draft)}>
                  <MessageSquare className="size-3.5" /> Review
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => setDraft(null)}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {voice.playbackBlocked && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={voice.resumePlayback}
              >
                <Play className="size-3.5" /> Play voice
              </Button>
            )}
            {paused && canStart && !ttsSpeaking && (
              <Button size="sm" className="h-8 flex-1 text-xs" onClick={resumeVoice}>
                <Play className="size-3.5" /> Resume
              </Button>
            )}
            {ttsSpeaking && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 flex-1 text-xs"
                onClick={pauseVoice}
              >
                <Pause className="size-3.5" /> Pause
              </Button>
            )}
            {!canStart && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 flex-1 text-xs"
                  disabled={voice.status !== "connected"}
                  onClick={() => voice.setMuted(!voice.muted)}
                >
                  {voice.muted ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
                  {voice.muted ? "Unmute" : "Mute"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  disabled={voice.status === "stopping"}
                  onClick={pauseVoice}
                >
                  <Pause className="size-3.5" /> Pause
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-8 text-xs"
                  disabled={voice.status === "stopping"}
                  onClick={stopVoice}
                >
                  <PhoneOff className="size-3.5" /> End
                </Button>
              </>
            )}
            {canStart && wake.status === "listening" && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 w-full text-xs"
                onClick={wake.stop}
              >
                <MicOff className="size-3.5" /> Disable wake listening
              </Button>
            )}
          </div>
        </div>
      )}

      {activeMedia && (
        <div className="space-y-2 border-t border-border/80 pt-2.5 first:border-t-0 first:pt-0">
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-primary">
              <Music className="size-3.5 shrink-0" />
              <span className="truncate">Playing: {activeMedia.query}</span>
            </p>
            <Button
              size="icon"
              variant="ghost"
              className="size-6 shrink-0"
              aria-label="Close media player"
              onClick={() => setActiveMedia(null)}
            >
              <X className="size-3.5" />
            </Button>
          </div>
          {activeMedia.url ? (
            <MediaPlayer
              url={activeMedia.url}
              title={activeMedia.query}
              kind={activeMedia.media}
              autoPlay
              compact
              onClose={() => setActiveMedia(null)}
            />
          ) : (
            <Button variant="outline" size="sm" className="w-full text-xs" asChild>
              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(activeMedia.query)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Play className="size-3.5" /> Open results for {activeMedia.query}
              </a>
            </Button>
          )}
        </div>
      )}
    </aside>
  );
}
