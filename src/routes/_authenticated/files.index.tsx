import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Download,
  FileUp,
  Folder,
  FolderPlus,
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { downloadText, readAloud } from "@/components/WorkspacePanels";
import { useBuddyVoice } from "@/contexts/LiveVoiceContext";
import { supabase } from "@/integrations/supabase/client";
import { saveLibraryItem } from "@/lib/workspace.functions";
import { defaultSettings, safeMediaUrl, settingsSchema } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/files/")({
  head: () => ({ meta: [{ title: "Files & Folders — BuddyX" }] }),
  component: FilesOverviewPage,
});

function FilesOverviewPage() {
  const qc = useQueryClient();
  const save = useServerFn(saveLibraryItem);
  const voiceCtx = useBuddyVoice();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [newFolder, setNewFolder] = useState("");
  const [targetFolder, setTargetFolder] = useState("Notes");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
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

  const folders = useQuery({
    queryKey: ["folders"],
    queryFn: async () => {
      const r = await supabase.from("folders").select("*").order("name");
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const items = useQuery({
    queryKey: ["library"],
    queryFn: async () => {
      const r = await supabase
        .from("library_items")
        .select("*")
        .order("created_at", { ascending: false });
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const settings = workspace.data ?? defaultSettings;

  async function createFolder(e: React.FormEvent) {
    e.preventDefault();
    const name = newFolder.trim();
    if (!name) return;
    const r = await supabase
      .from("folders")
      .upsert({ name }, { onConflict: "name" })
      .select("id")
      .single();
    if (r.error) {
      toast.error("Could not create folder.");
      return;
    }
    setNewFolder("");
    setTargetFolder(name);
    void qc.invalidateQueries({ queryKey: ["folders"] });
    toast.success(`Folder “${name}” ready`);
  }

  function handleUploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const folderName = targetFolder.trim() || "Uploads";
    const isAudio = file.type.startsWith("audio/");
    const isVideo = file.type.startsWith("video/");
    const isText =
      file.type.startsWith("text/") || /\.(txt|md|csv|json|ts|tsx|js|py|html)$/i.test(file.name);

    if ((isAudio || isVideo) && file.size > 1_000_000) {
      toast.error(
        "Media files saved in folders must be under 1 MB (or save via HTTPS/YouTube URL).",
      );
      return;
    }
    if (!isAudio && !isVideo && file.size > 1_000_000) {
      toast.error("Uploaded files must be under 1 MB.");
      return;
    }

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
              content: `Uploaded file (${file.type || "binary"}, ${Math.round(file.size / 1024)} KB)`,
              url: safeMediaUrl(raw),
            },
          });
        }
        await qc.invalidateQueries({ queryKey: ["library"] });
        await qc.invalidateQueries({ queryKey: ["folders"] });
        toast.success(`Uploaded ${file.name} to ${folderName}`);
      } catch {
        toast.error("Could not upload file to library.");
      } finally {
        setBusy(false);
      }
    };

    if (isText) reader.readAsText(file);
    else reader.readAsDataURL(file);
  }

  return (
    <div className="buddy-panel-enter flex min-h-0 flex-1 flex-col overflow-y-auto p-5 md:p-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold">Files &amp; Folders</h1>
            <p className="text-sm text-muted-foreground">
              Every folder opens as its own dedicated page. Upload notes, audio, video, or links.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleUploadFile}
              aria-label="Upload file into folder"
            />
            <Button variant="outline" disabled={busy} onClick={() => fileInputRef.current?.click()}>
              <FileUp className="size-4" /> Upload file
            </Button>
            <Button onClick={() => setShowAdd(!showAdd)}>
              <Plus className="size-4" /> Add note / media
            </Button>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          <form
            onSubmit={(e) => void createFolder(e)}
            className="flex items-end gap-2 rounded-2xl border bg-card/70 p-4"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor="new-folder-name">Create a dedicated folder page</Label>
              <Input
                id="new-folder-name"
                placeholder="e.g. Physics, Music, Coding Notes"
                value={newFolder}
                onChange={(e) => setNewFolder(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={!newFolder.trim()}>
              <FolderPlus className="size-4" /> Create
            </Button>
          </form>

          <div className="flex items-end gap-2 rounded-2xl border bg-card/70 p-4">
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor="upload-target-folder">Target folder for quick uploads</Label>
              <Input
                id="upload-target-folder"
                placeholder="Folder name"
                value={targetFolder}
                onChange={(e) => setTargetFolder(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              Choose file
            </Button>
          </div>
        </div>

        {showAdd && (
          <form
            className="space-y-3 rounded-2xl border bg-card/80 p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await save({
                  data: {
                    title,
                    folder: targetFolder.trim() || "Notes",
                    kind,
                    content,
                    url,
                  },
                });
                await qc.invalidateQueries({ queryKey: ["library"] });
                await qc.invalidateQueries({ queryKey: ["folders"] });
                setShowAdd(false);
                setTitle("");
                setContent("");
                setUrl("");
                toast.success("Item saved to folder!");
              } catch {
                toast.error("Could not save item.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                aria-label="Item title"
                placeholder="Title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Input
                aria-label="Item folder"
                placeholder="Folder"
                required
                value={targetFolder}
                onChange={(e) => setTargetFolder(e.target.value)}
              />
              <select
                aria-label="Item type"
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
                placeholder="Write note contents…"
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
              Save to folder
            </Button>
          </form>
        )}

        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold">Folders</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {folders.data?.map((folder) => {
              const count = (items.data ?? []).filter((i) => i.folder_id === folder.id).length;
              return (
                <Link
                  key={folder.id}
                  to="/files/$folderId"
                  params={{ folderId: folder.id }}
                  className="group flex items-center justify-between gap-3 rounded-2xl border bg-card/70 p-4 transition-all hover:border-primary/45 hover:bg-accent/60"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                      <Folder className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold group-hover:text-primary">
                        {folder.name}
                      </p>
                      <p className="text-xs text-muted-foreground">{count} item(s)</p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-primary">Open →</span>
                </Link>
              );
            })}
            {folders.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No folders yet. Create one above or upload a file!
              </p>
            )}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold">All recent files &amp; media</h2>
            <Input
              className="max-w-xs"
              placeholder="Search all items…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {(items.data ?? [])
              .filter((i) => `${i.title} ${i.content}`.toLowerCase().includes(search.toLowerCase()))
              .map((i) => (
                <article key={i.id} className="space-y-2.5 rounded-2xl border bg-card/70 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words font-semibold">{i.title}</h3>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0"
                      aria-label={`Delete ${i.title}`}
                      onClick={async () => {
                        const r = await supabase.from("library_items").delete().eq("id", i.id);
                        if (r.error) toast.error("Could not delete item.");
                        else void qc.invalidateQueries({ queryKey: ["library"] });
                      }}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                  {i.kind === "note" ? (
                    <>
                      <p className="line-clamp-4 whitespace-pre-wrap break-words text-sm text-muted-foreground">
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
          </div>
        </section>
      </div>
    </div>
  );
}
