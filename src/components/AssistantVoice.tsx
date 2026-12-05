import { Mic, MicOff, Pause, Phone, PhoneOff, Play, X, MessageSquare } from "lucide-react";
import { useBuddyVoice } from "@/contexts/LiveVoiceContext";
import { Button } from "@/components/ui/button";
import { BuddyAvatar } from "./BuddyAvatar";
import { VoiceWave } from "./VoiceWave";

export function AssistantVoice({ name, showAvatar }: { name: string; showAvatar: boolean }) {
  const {
    voice,
    wake,
    captions,
    draft,
    setDraft,
    usage,
    thinking,
    ttsSpeaking,
    paused,
    consent,
    setConsent,
    avatarState,
    avatarGender,
    canStart,
    startVoice,
    stopVoice,
    pauseVoice,
    resumeVoice,
    reviewDraft,
  } = useBuddyVoice();

  const listening = wake.status === "listening";
  const statusText = voice.speaking
    ? "BuddyX is speaking…"
    : ttsSpeaking
      ? "Reading reply aloud…"
      : paused
        ? "Voice paused"
        : thinking
          ? "Thinking on your request…"
          : listening
            ? "Listening for Hey BuddyX"
            : voice.status === "connecting"
              ? "Connecting voice…"
              : voice.status === "stopping"
                ? "Ending voice…"
                : voice.status === "connected"
                  ? voice.muted
                    ? "Voice connected · Muted"
                    : "Voice connected · Listening to you"
                  : `Ready for you, ${name}`;

  const activeStage =
    avatarState === "speaking" || avatarState === "listening" || avatarState === "thinking";

  return (
    <section className="buddy-panel-enter relative flex flex-col items-center text-center">
      <div className="mb-3 flex items-center gap-2 rounded-full border border-border/80 bg-card/80 px-3.5 py-1.5 text-xs text-muted-foreground">
        <span
          className={`size-2 rounded-full ${
            avatarState === "speaking"
              ? "bg-primary animate-ping"
              : listening || voice.status === "connected"
                ? "bg-primary"
                : "bg-muted-foreground"
          }`}
        />
        <span role="status" className="font-medium text-foreground/90">
          {statusText}
        </span>
      </div>

      {showAvatar && (
        <div
          className={`relative rounded-3xl border px-6 py-4 transition-all duration-300 ${
            avatarState === "speaking"
              ? "border-primary/50 bg-card/90 shadow-glow"
              : activeStage
                ? "border-primary/25 bg-card/60"
                : "border-transparent bg-transparent"
          }`}
        >
          <BuddyAvatar state={avatarState} gender={avatarGender} />
          <div className="mt-2 flex items-center justify-center gap-3">
            <VoiceWave state={avatarState} level={voice.audioLevel} />
          </div>
        </div>
      )}

      {!showAvatar && activeStage && (
        <div className="my-4 rounded-2xl border border-primary/30 bg-card/80 px-6 py-4 shadow-glow">
          <VoiceWave state={avatarState} level={voice.audioLevel} />
        </div>
      )}

      <h1 className="mt-2 font-display text-4xl font-semibold">BuddyX</h1>
      {!canStart && (
        <p className="mt-1 text-xs text-muted-foreground">
          Switch pages anytime — BuddyX stays talking in the corner.
        </p>
      )}

      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {canStart ? (
          <>
            {paused ? (
              <Button onClick={resumeVoice}>
                <Play /> Resume voice
              </Button>
            ) : (
              <Button onClick={startVoice}>
                <Phone /> Start voice
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() =>
                listening || wake.status === "starting" ? wake.stop() : setConsent(true)
              }
            >
              <Mic />
              {listening || wake.status === "starting"
                ? "Disable wake listening"
                : "Enable wake listening"}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outline"
              disabled={voice.status !== "connected"}
              onClick={() => voice.setMuted(!voice.muted)}
            >
              {voice.muted ? <MicOff /> : <Mic />}
              {voice.muted ? "Unmute" : "Mute"}
            </Button>
            <Button variant="outline" disabled={voice.status === "stopping"} onClick={pauseVoice}>
              <Pause /> Pause
            </Button>
            <Button
              variant="destructive"
              disabled={voice.status === "stopping"}
              onClick={stopVoice}
            >
              <PhoneOff /> End voice
            </Button>
          </>
        )}
      </div>

      <audio ref={voice.audioRef} className="hidden" aria-label="BuddyX voice playback" />
      {voice.playbackBlocked && (
        <Button className="mt-3" variant="outline" onClick={voice.resumePlayback}>
          <Play /> Play voice
        </Button>
      )}
      {(voice.error || wake.error) && (
        <p role="alert" className="mt-3 max-w-lg text-sm text-destructive">
          {voice.error || wake.error}
        </p>
      )}
      {usage !== null && (
        <p className="mt-2 text-xs text-muted-foreground">
          Voice usage: {usage.toFixed(0)} seconds
          {voice.finalized === false ? " · final usage unconfirmed" : ""}
        </p>
      )}
      {thinking && <p className="mt-3 text-sm text-muted-foreground">Working on your request…</p>}

      {captions.length > 0 && (
        <div
          className="mt-5 max-h-48 w-full max-w-xl space-y-2 overflow-y-auto rounded-2xl border border-border/80 bg-card/70 p-4 text-left"
          aria-label="Voice captions"
        >
          {captions.map((c, i) => (
            <p key={i} className="text-sm leading-relaxed">
              <span
                className={
                  c.role === "user"
                    ? "font-medium text-muted-foreground"
                    : "font-semibold text-primary"
                }
              >
                {c.role === "user" ? "You" : "BuddyX"}:{" "}
              </span>
              {c.text}
            </p>
          ))}
        </div>
      )}

      {draft && (
        <div className="mt-4 w-full max-w-xl space-y-3 rounded-lg border bg-card p-4 text-left">
          <p className="text-xs font-semibold text-primary">Prepared command · not saved yet</p>
          <p className="text-sm">{draft}</p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => reviewDraft(draft)}>
              <MessageSquare /> Review command
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {consent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wake-title"
        >
          <div className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6 text-left">
            <div className="flex items-center justify-between">
              <h2 id="wake-title" className="text-lg font-semibold">
                Hey BuddyX listening
              </h2>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Close listening consent"
                onClick={() => setConsent(false)}
              >
                <X />
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Your microphone stays active while this page is open. Your browser’s speech service
              may process audio to detect “Hey BuddyX”. Detection starts a live Gemini voice
              session. It cannot listen when the app is closed.
            </p>
            <Button
              className="w-full"
              onClick={() => {
                setConsent(false);
                wake.start();
              }}
            >
              Allow wake listening
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
