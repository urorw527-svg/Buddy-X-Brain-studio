import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import {
  ArrowLeft,
  Bell,
  Brain,
  CalendarDays,
  Download,
  FileText,
  Folder,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
  Mic,
  MicOff,
  Music,
  Paperclip,
  Phone,
  Play,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AssistantVoice } from "@/components/AssistantVoice";
import { MediaPlayer } from "@/components/MediaPlayer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { downloadText, readAloud } from "@/components/WorkspacePanels";
import { useBuddyVoice } from "@/contexts/LiveVoiceContext";
import { supabase } from "@/integrations/supabase/client";
import { sendToBuddy } from "@/lib/buddy.functions";
import type { ChatAttachment } from "@/lib/buddy.server";
import { defaultSettings, settingsSchema, type BuddyAction } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({
    meta: [
      { title: "BuddyX — personal assistant workspace" },
      {
        name: "description",
        content:
          "Your voice-first personal assistant for reminders, daily plans, study, saved media and conversations.",
      },
      { property: "og:title", content: "BuddyX — personal assistant workspace" },
      {
        property: "og:description",
        content: "An assistant that listens, plans and remembers, with chat as one of its tools.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssistantChatPage,
});

type Msg = { id: string; role: string; content: string; created_at?: string };
const ACT_RE = /\n<!--actions:(.*)-->$/s;

function splitActions(content: string): { text: string; actions: BuddyAction[] } {
  const match = content.match(ACT_RE);
  if (!match) return { text: content, actions: [] };
  try {
    return {
      text: content.replace(ACT_RE, ""),
      actions: JSON.parse(match[1] ?? "[]") as BuddyAction[],
    };
  } catch {
    return { text: content, actions: [] };
  }
}

type BrowserSpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function AssistantChatPage() {
  const qc = useQueryClient();
  const send = useServerFn(sendToBuddy);
  const voiceCtx = useBuddyVoice();

  const [topicId, setTopicId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [view, setView] = useState<"assistant" | "chat">("assistant");
  const [topicSearch, setTopicSearch] = useState("");
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [dictating, setDictating] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<BrowserSpeechRec | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const r = await supabase.from("profiles").select("*").maybeSingle();
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      const r = await supabase.from("workspace_settings").select("settings").maybeSingle();
      if (r.error) throw r.error;
      return settingsSchema.parse(r.data?.settings ?? defaultSettings);
    },
  });

  const topics = useQuery({
    queryKey: ["topics"],
    queryFn: async () => {
      const r = await supabase
        .from("topics")
        .select("id,title,updated_at")
        .order("updated_at", { ascending: false });
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const reminders = useQuery({
    queryKey: ["reminders"],
    queryFn: async () => {
      const r = await supabase.from("reminders").select("*").eq("done", false).order("due_at");
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const memories = useQuery({
    queryKey: ["memories"],
    queryFn: async () => {
      const r = await supabase
        .from("memories")
        .select("*")
        .order("created_at", { ascending: false });
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const tasks = useQuery({
    queryKey: ["planner-overview"],
    queryFn: async () => {
      const day = new Date().toLocaleDateString("en-CA");
      const r = await supabase.from("planner_tasks").select("*").eq("day", day);
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const messages = useQuery({
    queryKey: ["messages", topicId],
    enabled: Boolean(topicId),
    queryFn: async () => {
      if (!topicId) return [];
      const r = await supabase
        .from("messages")
        .select("id,role,content,created_at")
        .eq("topic_id", topicId)
        .order("created_at");
      if (r.error) throw r.error;
      return r.data as Msg[];
    },
  });

  const mutation = useMutation({
    mutationFn: (payload: { text: string; file?: ChatAttachment | undefined }) =>
      send({
        data: {
          text: payload.text,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          topicId,
          attachment: payload.file,
        },
      }),
    onMutate: (payload) => setPending(payload.text),
    onSuccess: async (r) => {
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setTopicId(r.topicId);
      const mediaAction = r.actions.find(
        (a): a is Extract<BuddyAction, { kind: "media" }> => a.kind === "media",
      );
      if (mediaAction) {
        voiceCtx.setActiveMedia({
          query: mediaAction.query,
          media: mediaAction.media,
          url: mediaAction.url ?? "",
        });
      }
      await qc.invalidateQueries();
    },
    onError: () => toast.error("Could not reach BuddyX. Check saved items before repeating."),
    onSettled: () => {
      setPending(null);
      inputRef.current?.focus();
    },
  });

  const settings = workspace.data ?? defaultSettings;
  const name = profile.data?.nickname || profile.data?.name || "friend";

  const {
    setFullViewVisible,
    registerReviewHandler,
    registerOpenVoiceHandler,
    consumePendingReview,
  } = voiceCtx;

  useEffect(() => {
    setFullViewVisible(view === "assistant");
    return () => setFullViewVisible(false);
  }, [view, setFullViewVisible]);

  useEffect(() => {
    const onReview = (command: string) => {
      setText(command);
      setView("chat");
      setTimeout(() => inputRef.current?.focus(), 0);
    };
    registerReviewHandler(onReview);
    registerOpenVoiceHandler(() => setView("assistant"));
    const queued = consumePendingReview();
    if (queued) onReview(queued);
    return () => {
      registerReviewHandler(null);
      registerOpenVoiceHandler(null);
    };
  }, [registerReviewHandler, registerOpenVoiceHandler, consumePendingReview]);

  useEffect(() => {
    if (view === "chat") {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.data, pending, view]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  function review(command: string) {
    setText(command);
    setView("chat");
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function ask(command: string, file?: ChatAttachment | undefined) {
    if (mutation.isPending) return;
    setView("chat");
    mutation.mutate({ text: command, file });
  }

  function submit() {
    const value = text.trim();
    if ((!value && !attachment) || mutation.isPending) return;
    const currentFile = attachment ?? undefined;
    setText("");
    setAttachment(null);
    ask(value || `Please analyze the attached file: ${currentFile?.name ?? "file"}`, currentFile);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Please choose a file under 4 MB.");
      return;
    }
    const isTextLike =
      file.type.startsWith("text/") ||
      /\.(txt|md|csv|json|ts|tsx|js|py|html|css)$/i.test(file.name);
    const reader = new FileReader();
    if (isTextLike) {
      reader.onload = () => {
        setAttachment({
          name: file.name,
          mimeType: file.type || "text/plain",
          textContent: String(reader.result ?? "").slice(0, 50_000),
        });
        toast.success(`Attached ${file.name}`);
      };
      reader.readAsText(file);
    } else {
      reader.onload = () => {
        const result = String(reader.result ?? "");
        const comma = result.indexOf(",");
        const dataBase64 = comma >= 0 ? result.slice(comma + 1) : result;
        setAttachment({
          name: file.name,
          mimeType: file.type || "application/octet-stream",
          dataBase64,
        });
        toast.success(`Attached ${file.name}`);
      };
      reader.readAsDataURL(file);
    }
  }

  function toggleDictation() {
    if (dictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setDictating(false);
      return;
    }
    const SpeechCtor =
      (
        window as unknown as {
          SpeechRecognition?: new () => BrowserSpeechRec;
          webkitSpeechRecognition?: new () => BrowserSpeechRec;
        }
      ).SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => BrowserSpeechRec;
        }
      ).webkitSpeechRecognition;

    if (!SpeechCtor) {
      toast.error(
        "Quick mic dictation is not supported in this browser — use Talk for live voice.",
      );
      return;
    }

    const rec = new SpeechCtor();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = settings.userInfo.preferredLanguage.toLowerCase().includes("bangla")
      ? "bn-BD"
      : "en-US";
    rec.onresult = (event) => {
      const spoken = Array.from(
        { length: event.results.length },
        (_, i) => event.results[i]?.[0]?.transcript ?? "",
      )
        .join(" ")
        .trim();
      if (spoken) {
        setText((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
        inputRef.current?.focus();
      }
    };
    rec.onerror = () => {
      setDictating(false);
      toast.error("Could not hear speech. Try speaking closer to the mic.");
    };
    rec.onend = () => setDictating(false);
    recognitionRef.current = rec;
    setDictating(true);
    rec.start();
  }

  async function deleteMessage(id: string) {
    const r = await supabase.from("messages").delete().eq("id", id);
    if (r.error) toast.error("Could not delete message.");
    else void qc.invalidateQueries({ queryKey: ["messages", topicId] });
  }

  async function deleteTopic(id: string) {
    await supabase.from("messages").delete().eq("topic_id", id);
    const r = await supabase.from("topics").delete().eq("id", id);
    if (r.error) {
      toast.error("Could not delete conversation.");
      return;
    }
    if (topicId === id) setTopicId(null);
    void qc.invalidateQueries({ queryKey: ["topics"] });
    toast.success("Conversation removed.");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b bg-card/40 px-4 py-3.5 md:px-8">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate font-display text-lg font-semibold">
            {view === "assistant"
              ? `Workspace · Welcome, ${name}`
              : (topics.data?.find((t) => t.id === topicId)?.title ?? "New conversation")}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border bg-background p-0.5">
            <Button
              variant={view === "assistant" ? "default" : "ghost"}
              size="sm"
              className="h-8 rounded-lg"
              onClick={() => setView("assistant")}
            >
              <LayoutDashboard className="size-3.5" /> Assistant
            </Button>
            <Button
              variant={view === "chat" ? "default" : "ghost"}
              size="sm"
              className="h-8 rounded-lg"
              onClick={() => setView("chat")}
            >
              <MessageSquare className="size-3.5" /> Chat
            </Button>
          </div>
          {view === "chat" && voiceCtx.canStart && (
            <Button variant="outline" size="sm" onClick={voiceCtx.startVoice}>
              <Phone className="size-3.5" /> Talk
            </Button>
          )}
          {view === "chat" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTopicId(null)}
              aria-label="Start new chat"
            >
              <Plus className="size-3.5" /> New chat
            </Button>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {view === "assistant" ? (
          <div className="buddy-panel-enter px-5 pb-10 pt-6 md:px-10">
            <AssistantVoice name={name} showAvatar={settings.avatar} />

            <div className="mx-auto mt-8 grid max-w-4xl grid-cols-2 gap-3 border-t py-5 md:grid-cols-4">
              <Link
                to="/calendar"
                className="flex flex-col gap-1.5 rounded-2xl border bg-card/70 p-4 transition-all hover:border-primary/40 hover:bg-accent/50"
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Bell className="size-4 text-primary" /> Upcoming alarms
                </span>
                <span className="text-2xl font-semibold">{reminders.data?.length ?? 0}</span>
              </Link>
              <Link
                to="/planner"
                className="flex flex-col gap-1.5 rounded-2xl border bg-card/70 p-4 transition-all hover:border-primary/40 hover:bg-accent/50"
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CalendarDays className="size-4 text-primary" /> Today’s tasks
                </span>
                <span className="text-2xl font-semibold">
                  {tasks.data?.filter((t) => !t.done).length ?? 0}
                </span>
              </Link>
              <Link
                to="/brain"
                className="flex flex-col gap-1.5 rounded-2xl border bg-card/70 p-4 transition-all hover:border-primary/40 hover:bg-accent/50"
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Brain className="size-4 text-primary" /> Brain &amp; memories
                </span>
                <span className="text-2xl font-semibold">{memories.data?.length ?? 0}</span>
              </Link>
              <Link
                to="/files"
                className="flex flex-col gap-1.5 rounded-2xl border bg-card/70 p-4 transition-all hover:border-primary/40 hover:bg-accent/50"
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Folder className="size-4 text-primary" /> Files &amp; folders
                </span>
                <span className="text-2xl font-semibold">Open</span>
              </Link>
            </div>

            <div className="mx-auto grid max-w-4xl gap-5 border-t pt-5 md:grid-cols-2">
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Next up</h2>
                  <Link to="/calendar" className="text-xs font-medium text-primary hover:underline">
                    Open calendar
                  </Link>
                </div>
                {reminders.data?.slice(0, 3).map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 border-b py-2.5 text-sm"
                  >
                    <span className="truncate">{r.title}</span>
                    <time className="shrink-0 text-xs text-muted-foreground">
                      {new Date(r.due_at).toLocaleString()}
                    </time>
                  </div>
                ))}
                {reminders.data?.length === 0 && (
                  <p className="text-sm text-muted-foreground">No upcoming reminders.</p>
                )}
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Recent chats (remembered)</h2>
                  <Button size="sm" variant="ghost" onClick={() => setView("chat")}>
                    Open chats
                  </Button>
                </div>
                {topics.data?.slice(0, 3).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTopicId(t.id);
                      setView("chat");
                    }}
                    className="flex w-full items-center justify-between gap-2 border-b py-2.5 text-left text-sm transition-colors hover:text-primary"
                  >
                    <span className="truncate">{t.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(t.updated_at).toLocaleDateString()}
                    </span>
                  </button>
                ))}
                {topics.data?.length === 0 && (
                  <p className="text-sm text-muted-foreground">No closed chats yet.</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="buddy-panel-enter mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside className="space-y-3 rounded-2xl border bg-card/60 p-3.5 lg:sticky lg:top-4 lg:max-h-[72vh] lg:overflow-y-auto">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Chats &amp; closed history</h2>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label="New conversation"
                  onClick={() => setTopicId(null)}
                >
                  <Plus className="size-4" />
                </Button>
              </div>
              <Input
                placeholder="Filter chats…"
                aria-label="Filter conversations"
                value={topicSearch}
                onChange={(e) => setTopicSearch(e.target.value)}
              />
              <div className="space-y-1">
                {topics.data
                  ?.filter((t) => t.title.toLowerCase().includes(topicSearch.toLowerCase()))
                  .map((t) => (
                    <div key={t.id} className="group flex items-center gap-1">
                      <Button
                        variant={topicId === t.id ? "secondary" : "ghost"}
                        size="sm"
                        className="h-auto flex-1 justify-start whitespace-normal py-2 text-left text-xs"
                        onClick={() => setTopicId(t.id)}
                      >
                        <span className="line-clamp-2">{t.title}</span>
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7 shrink-0 opacity-60 hover:opacity-100"
                        aria-label={`Delete conversation ${t.title}`}
                        onClick={() => void deleteTopic(t.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                {topics.data?.length === 0 && (
                  <p className="text-xs text-muted-foreground">No past conversations yet.</p>
                )}
              </div>
            </aside>

            <div className="space-y-5">
              {!topicId && !pending && (
                <div className="rounded-2xl border bg-card/50 p-6">
                  <div className="flex items-center gap-2 text-primary">
                    <Sparkles className="size-4" />
                    <span className="text-xs font-semibold uppercase tracking-wide">
                      Memory &amp; Closed-Chat Continuity Active
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-semibold">
                    What can BuddyX do for you, {name}?
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Ask for live news or weather, set alarms directly, play songs/videos inside
                    BuddyX, upload files, organize schedules, or give advice so BuddyX gets smarter.
                  </p>
                </div>
              )}

              {messages.data?.map((m) => (
                <Bubble
                  key={m.id}
                  message={m}
                  large={settings.playerSize === "large"}
                  onDelete={() => void deleteMessage(m.id)}
                />
              ))}

              {pending && (
                <Bubble message={{ id: "pending", role: "user", content: pending }} large={false} />
              )}
              {pending && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Sparkles className="size-4 animate-spin text-primary" /> BuddyX is working…
                </p>
              )}
              <div ref={endRef} />
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t bg-card/85 px-4 pb-4 pt-3 backdrop-blur-md md:px-8">
        <div className="mx-auto max-w-4xl">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {settings.shortcuts.map((s, i) => (
              <Button key={i} variant="ghost" size="sm" onClick={() => review(s.prompt)}>
                {s.label}
              </Button>
            ))}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                ask(
                  "Give me the latest breaking news and weather highlights for today with sources.",
                )
              }
            >
              <Search className="size-3.5" /> Live News
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/planner">
                <CalendarDays className="size-3.5" /> Auto-Plan
              </Link>
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <Link to="/brain">
                <GraduationCap className="size-3.5" /> Brain &amp; Study
              </Link>
            </Button>
            {view === "chat" && (
              <Button size="sm" variant="ghost" onClick={() => setView("assistant")}>
                <ArrowLeft className="size-3.5" /> Avatar Stage
              </Button>
            )}
          </div>

          {attachment && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3 py-1.5 text-xs">
              <FileText className="size-3.5 text-primary" />
              <span className="max-w-xs truncate font-medium">{attachment.name}</span>
              <button
                type="button"
                aria-label="Remove attached file"
                onClick={() => setAttachment(null)}
                className="rounded p-0.5 hover:bg-background/60"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-1.5 rounded-2xl border bg-background p-2 shadow-sm">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleFileChange}
              aria-label="Upload file to BuddyX"
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              title="Upload file, image, audio, or notes"
              aria-label="Upload file"
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={dictating ? "destructive" : "ghost"}
              title={dictating ? "Stop mic dictation" : "Voice dictation into message"}
              aria-label={dictating ? "Stop mic dictation" : "Dictate message with microphone"}
              onClick={toggleDictation}
            >
              {dictating ? <MicOff className="size-4 animate-pulse" /> : <Mic className="size-4" />}
            </Button>
            <Textarea
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder="Ask BuddyX anything, give advice, play music/video, or upload a file…"
              aria-label="Assistant command"
              rows={1}
              className="max-h-32 min-h-10 flex-1 resize-none border-0 shadow-none focus-visible:ring-0"
            />
            <Button
              size="icon"
              aria-label="Send command"
              onClick={submit}
              disabled={mutation.isPending || (!text.trim() && !attachment)}
            >
              <Send className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Bubble({
  message,
  large,
  onDelete,
}: {
  message: Msg;
  large: boolean;
  onDelete?: () => void;
}) {
  if (message.role === "user") {
    return (
      <div className="group flex items-start justify-end gap-2">
        {onDelete && (
          <Button
            size="icon"
            variant="ghost"
            className="size-7 opacity-0 transition-opacity group-hover:opacity-100"
            aria-label="Delete message"
            onClick={onDelete}
          >
            <Trash2 className="size-3.5" />
          </Button>
        )}
        <div className="max-w-[85%] rounded-2xl bg-secondary px-4 py-3 text-sm whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }
  const { text, actions } = splitActions(message.content);
  return (
    <div className="group space-y-3 rounded-2xl border bg-card/55 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-primary">BuddyX</p>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Read reply aloud"
            title="Read aloud"
            onClick={() => readAloud(text)}
          >
            <Volume2 className="size-3.5" />
          </Button>
          {onDelete && (
            <Button
              size="icon"
              variant="ghost"
              className="size-7 opacity-60 hover:opacity-100"
              aria-label="Delete reply"
              onClick={onDelete}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
      <div className="prose prose-sm max-w-none break-words text-foreground [&_a]:text-primary">
        <ReactMarkdown>{text}</ReactMarkdown>
      </div>
      {actions.map((a, i) => (
        <ActionCard key={i} action={a} large={large} />
      ))}
    </div>
  );
}

function ActionCard({ action: a, large }: { action: BuddyAction; large: boolean }) {
  const voiceCtx = useBuddyVoice();
  const base = "flex flex-wrap items-center gap-2 rounded-xl border bg-background/80 p-3 text-sm";
  if (a.kind === "reminder") {
    return (
      <div className={base}>
        <Bell className="size-4 text-primary" />
        <span>
          Alarm set: {a.title} · {new Date(a.due_at).toLocaleString()}
          {a.recurrence && a.recurrence !== "once" ? ` · ${a.recurrence}` : ""}
        </span>
      </div>
    );
  }
  if (a.kind === "memory") {
    return (
      <div className={base}>
        <Brain className="size-4 text-primary" />
        <span>
          {a.tag && a.tag !== "GENERAL" ? `[${a.tag}] ` : ""}
          {a.content}
        </span>
      </div>
    );
  }
  if (a.kind === "deleted") {
    return (
      <div className={base}>
        <Trash2 className="size-4 text-destructive" />
        <span>Deleted: {a.target}</span>
      </div>
    );
  }
  if (a.kind === "workspace") return <div className={base}>{a.message}</div>;
  if (a.kind === "library") {
    return (
      <div className={base}>
        <Folder className="size-4 text-primary" />
        <span>
          Saved {a.title} in {a.folder}
        </span>
      </div>
    );
  }
  if (a.kind === "planner") return <div className={base}>Task added: {a.title}</div>;
  if (a.kind === "study") return <div className={base}>Flashcards saved: {a.subject}</div>;
  if (a.kind === "media") {
    return a.url ? (
      <div className="space-y-2">
        <div className={base}>
          {a.media === "music" ? (
            <Music className="size-4 text-primary" />
          ) : (
            <Play className="size-4 text-primary" />
          )}
          <span className="min-w-0 flex-1 truncate">{a.query}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              voiceCtx.setActiveMedia({ query: a.query, media: a.media, url: a.url ?? "" })
            }
          >
            <Play className="size-3.5" /> Dock Play
          </Button>
        </div>
        <MediaPlayer url={a.url} title={a.query} kind={a.media} large={large} />
      </div>
    ) : (
      <Button variant="outline" asChild>
        <a
          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(a.query)}`}
          target="_blank"
          rel="noreferrer"
        >
          {a.media === "music" ? <Music /> : <Play />}Search for {a.query}
        </a>
      </Button>
    );
  }
  return (
    <Button variant="outline" onClick={() => downloadText(a.filename, a.content)}>
      <Download /> Download {a.filename}
    </Button>
  );
}
