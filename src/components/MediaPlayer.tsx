import { useRef, useState } from "react";
import { ExternalLink, FolderPlus, Pause, Play, X } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveLibraryItem } from "@/lib/workspace.functions";
import { safeMediaUrl, youtubeId } from "@/lib/workspace";

export function MediaPlayer({
  url,
  title,
  kind = "video",
  large = false,
  autoPlay = false,
  compact = false,
  onClose,
}: {
  url: string;
  title: string;
  kind?: "video" | "music";
  large?: boolean;
  autoPlay?: boolean;
  compact?: boolean;
  onClose?: () => void;
}) {
  const safe = safeMediaUrl(url);
  const id = youtubeId(safe);
  const [folder, setFolder] = useState("Media");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pausedState, setPausedState] = useState(!autoPlay);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const save = useServerFn(saveLibraryItem);
  const qc = useQueryClient();

  if (!safe) return null;

  const embedSrc = id
    ? `https://www.youtube-nocookie.com/embed/${id}?rel=0&enablejsapi=1${autoPlay ? "&autoplay=1" : ""}`
    : "";

  function togglePlayPause() {
    if (id && iframeRef.current?.contentWindow) {
      const command = pausedState ? "playVideo" : "pauseVideo";
      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({ event: "command", func: command, args: [] }),
        "*",
      );
      setPausedState(!pausedState);
      return;
    }
    const element = kind === "music" ? audioRef.current : videoRef.current;
    if (!element) return;
    if (element.paused) {
      void element.play().catch(() => setFailed(true));
      setPausedState(false);
    } else {
      element.pause();
      setPausedState(true);
    }
  }

  return (
    <div className={`w-full space-y-2 ${large ? "" : "max-w-xl"}`}>
      {id ? (
        <iframe
          ref={iframeRef}
          title={title}
          className="aspect-video w-full rounded-lg border"
          src={embedSrc}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : kind === "music" ? (
        <audio
          ref={audioRef}
          className="w-full"
          src={safe}
          controls
          autoPlay={autoPlay}
          preload={autoPlay ? "auto" : "none"}
          onPlay={() => setPausedState(false)}
          onPause={() => setPausedState(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <video
          ref={videoRef}
          className="aspect-video w-full rounded-lg bg-muted"
          src={safe}
          controls
          autoPlay={autoPlay}
          preload="metadata"
          onPlay={() => setPausedState(false)}
          onPause={() => setPausedState(true)}
          onError={() => setFailed(true)}
        />
      )}
      {failed && (
        <p role="alert" className="text-xs text-destructive">
          This media could not play here.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="button" variant="outline" size="sm" onClick={togglePlayPause}>
          {pausedState ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
          {pausedState ? "Play" : "Pause"}
        </Button>
        {onClose && (
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            <X className="size-3.5" /> Close
          </Button>
        )}
        {!compact && (
          <>
            {!safe.startsWith("data:") && (
              <Button variant="ghost" size="sm" asChild>
                <a href={safe} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-3.5" /> Open
                </a>
              </Button>
            )}
            <Input
              aria-label="Save media folder"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              className="h-8 w-28"
            />
            <Button
              variant="outline"
              size="sm"
              disabled={saving || !folder.trim()}
              onClick={async () => {
                setSaving(true);
                try {
                  await save({
                    data: { title, folder: folder.trim(), kind, content: "", url: safe },
                  });
                  await qc.invalidateQueries({ queryKey: ["library"] });
                  await qc.invalidateQueries({ queryKey: ["folders"] });
                  toast.success("Saved to " + folder);
                } catch {
                  toast.error("Could not save media");
                } finally {
                  setSaving(false);
                }
              }}
            >
              <FolderPlus className="size-3.5" /> Save
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
