import { useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Download,
  FileUp,
  FolderOpen,
  Music,
  Play,
  Plus,
  Trash2,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { MediaPlayer } from "@/components/MediaPlayer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { downloadText, readAloud } from "@/components/WorkspacePanels";
import { useBuddyVoice } from "@/contexts/LiveVoiceContext";
import { supabase } from "@/integrations/supabase/client";
import { saveLibraryItem } from "@/lib/workspace.functions";
import { defaultSettings, safeMediaUrl, settingsSchema } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/files/$folderId")({
  head: () => ({ meta: [{ title: "Folder — BuddyX" }] }),
  component: FolderDetailPage,
});

function FolderDetailPage() {
  const { folderId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const save = useServerFn(saveLibraryItem);
  const voiceCtx = useBuddyVoice();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"note" | "video" | "music" | "link">("note");
  const [content, setContent] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      const r = await supabase.from("workspace_settings").select("settings").maybeSingle();
      if (r.error) throw r.error;
      return settingsSchema.parse(r.data?.settings ?? defaultSettings);
    },
  });

  const folder = useQuery({
    queryKey: ["folder", folderId],
    queryFn: async () => {
      const r = await supabase.from("folders").select("*").eq("id", folderId).maybeSingle();
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const items = useQuery({
    queryKey: ["library", folderId],
    queryFn: async () => {
      const r = await supabase
        .from("library_items")
        .select("*")
        .eq("folder_id", folderId)
        .order("created_at", { ascending: false });
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const settings = workspace.data ?? defaultSettings;
  const folderName = folder.data?.name ?? "Folder";

  function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 1_000_000) {
      toast.error("Please choose a file under 1 MB.");
      return;
    }
    const isAudio = file.type.startsWith("audio/");
    const isVideo = file.type.startsWith("video/");
    const isText =
      file.type.startsWith("text/") || /\.(txt|md|csv|json|ts|tsx|js|py|html)$/i.test(file.name);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setBusy(true);
        const raw = String(reader.result ?? "");
        if (isText) {
          await save({
            data: {
              title: file.name,
              folder: folderName,
              kind: "note",
              content: raw.slice(0, 90_000),
              url: "",
            },
          });
        } else if (isAudio || isVideo) {
          await save({
            data: {
              title: file.name,
              folder: folderName,
              kind: isAudio ? "music" : "video",
              content: "",
              url: raw,
            },
          });
        } else {
          await save({
            data: {
              title: file.name,
              folder: folderName,
              kind: "note",
              content: `Uploaded file (${file.type || "binary"})`,
              url: safeMediaUrl(raw),
            },
          });
        }
        await qc.invalidateQueries({ queryKey: ["library"] });
        await qc.invalidateQueries({ queryKey: ["folders"] });
        toast.success(`Uploaded ${file.name}`);
      } catch {
        toast.error("Upload failed.");
      } finally {
        setBusy(false);
      }
    };
    if (isText) reader.readAsText(file);
    else reader.readAsDataURL(file);
  }

  async function deleteCurrentFolder() {
    await supabase.from("library_items").delete().eq("folder_id", folderId);
    const r = await supabase.from("folders").delete().eq("id", folderId);
    if (r.error) {
      toast.error("Could not delete folder.");
      return;
    }
    await qc.invalidateQueries({ queryKey: ["folders"] });
    await qc.invalidateQueries({ queryKey: ["library"] });
    toast.success("Folder deleted.");
    void navigate({ to: "/files" });
  }

  return (
    <div className="buddy-panel-enter flex min-h-0 flex-1 flex-col overflow-y-auto p-5 md:p-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div className="space-y-1">
            <Link
              to="/files"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" /> Back to all folders
            </Link>
            <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
              <FolderOpen className="size-6 text-primary" /> {folderName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleUpload}
              aria-label="Upload file to this folder"
            />
            <Button variant="outline" disabled={busy} onClick={() => fileInputRef.current?.click()}>
              <FileUp className="size-4" /> Upload file
            </Button>
            <Button onClick={() => setAdding(!adding)}>
              <Plus className="size-4" /> Add item
            </Button>
            <Button
              variant="destructive"
              size="icon"
              aria-label="Delete this folder"
              title="Delete folder"
              onClick={() => void deleteCurrentFolder()}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </header>

        {adding && (
          <form
            className="space-y-3 rounded-2xl border bg-card/75 p-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await save({
                  data: { title, folder: folderName, kind, content, url },
                });
                await qc.invalidateQueries({ queryKey: ["library"] });
                setAdding(false);
                setTitle("");
                setContent("");
                setUrl("");
                toast.success("Saved to " + folderName);
              } catch {
                toast.error("Could not save item.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Item title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <select
                value={kind}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "note" || v === "video" || v === "music" || v === "link") setKind(v);
                }}
                className="h-9 rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="note">Note</option>
                <option value="video">Video</option>
                <option value="music">Music / Audio</option>
                <option value="link">Link</option>
              </select>
            </div>
            {kind === "note" ? (
              <Textarea
                rows={4}
                placeholder="Write notes…"
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            ) : (
              <Input
                type="url"
                placeholder="https://…"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            )}
            <Button type="submit" disabled={busy}>
              Save item
            </Button>
          </form>
        )}

        <Input
          placeholder={`Search inside ${folderName}…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="grid gap-4 md:grid-cols-2">
          {(items.data ?? [])
            .filter((i) => `${i.title} ${i.content}`.toLowerCase().includes(search.toLowerCase()))
            .map((i) => (
              <article key={i.id} className="space-y-3 rounded-2xl border bg-card/70 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="min-w-0 break-words font-semibold">{i.title}</h2>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 shrink-0"
                    aria-label={`Delete ${i.title}`}
                    onClick={async () => {
                      await supabase.from("library_items").delete().eq("id", i.id);
                      void qc.invalidateQueries({ queryKey: ["library"] });
                    }}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
                {i.kind === "note" ? (
                  <>
                    <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                      {i.content}
                    </p>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => readAloud(i.content)}>
                        <Volume2 className="size-3.5" /> Read
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => downloadText(`${i.title}.txt`, i.content)}
                      >
                        <Download className="size-3.5" /> Download
                      </Button>
                    </div>
                  </>
                ) : i.kind === "link" ? (
                  <a
                    href={safeMediaUrl(i.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-sm text-primary underline"
                  >
                    {i.url}
                  </a>
                ) : (
                  <div className="space-y-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        voiceCtx.setActiveMedia({
                          query: i.title,
                          media: i.kind === "music" ? "music" : "video",
                          url: i.url,
                        })
                      }
                    >
                      {i.kind === "music" ? (
                        <Music className="size-3.5" />
                      ) : (
                        <Play className="size-3.5" />
                      )}
                      Play in corner dock
                    </Button>
                    <MediaPlayer
                      url={i.url}
                      title={i.title}
                      kind={i.kind === "music" ? "music" : "video"}
                      large={settings.playerSize === "large"}
                    />
                  </div>
                )}
              </article>
            ))}
          {items.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              This folder is empty. Upload a file or add a note, audio, or video!
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
