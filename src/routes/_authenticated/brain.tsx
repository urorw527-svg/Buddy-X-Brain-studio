import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Brain,
  Clock,
  GraduationCap,
  MessageSquareOff,
  Pin,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { changeWorkspace } from "@/lib/workspace.functions";
import {
  defaultSettings,
  formatTaggedMemory,
  parseTaggedMemory,
  settingsSchema,
  type MemoryTag,
} from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/brain")({
  head: () => ({ meta: [{ title: "Brain, Memory & Study — BuddyX" }] }),
  component: BrainPage,
});

function BrainPage() {
  const qc = useQueryClient();
  const change = useServerFn(changeWorkspace);

  const [newMemory, setNewMemory] = useState("");
  const [newTag, setNewTag] = useState<MemoryTag>("PERMANENT");
  const [filterTag, setFilterTag] = useState<"ALL" | MemoryTag>("ALL");

  const [fromDt, setFromDt] = useState("");
  const [toDt, setToDt] = useState("");
  const [matchMsgText, setMatchMsgText] = useState("");
  const [selectedTopicId, setSelectedTopicId] = useState("all");

  const [subject, setSubject] = useState("Biology");
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      const r = await supabase.from("workspace_settings").select("settings").maybeSingle();
      if (r.error) throw r.error;
      return settingsSchema.parse(r.data?.settings ?? defaultSettings);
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

  const flashcards = useQuery({
    queryKey: ["flashcards"],
    queryFn: async () => {
      const r = await supabase.from("flashcards").select("*").order("created_at");
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const settings = workspace.data ?? defaultSettings;
  const parsedMemories = (memories.data ?? []).map((m) => ({
    ...m,
    ...parseTaggedMemory(m.content),
  }));
  const filteredMemories = parsedMemories.filter((m) => filterTag === "ALL" || m.tag === filterTag);

  const subjects = [...new Set((flashcards.data ?? []).map((c) => c.subject))];
  const activeSubject = subjects.includes(subject) ? subject : (subjects[0] ?? subject);
  const deck = (flashcards.data ?? []).filter(
    (c) => c.subject.toLowerCase() === activeSubject.toLowerCase(),
  );
  const currentCard = deck[cardIndex % Math.max(1, deck.length)];

  async function addMemory(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemory.trim()) return;
    const content = formatTaggedMemory(newTag, newMemory.trim());
    const r = await supabase.from("memories").insert({ content });
    if (r.error) {
      toast.error("Could not save memory.");
      return;
    }
    setNewMemory("");
    void qc.invalidateQueries({ queryKey: ["memories"] });
    toast.success("Memory saved!");
  }

  async function deleteTimeHistory(e: React.FormEvent) {
    e.preventDefault();
    if (!fromDt && !toDt && !matchMsgText.trim() && selectedTopicId === "all") {
      toast.error("Pick a time range, topic, or matching text first.");
      return;
    }
    let query = supabase.from("messages").select("id,content,created_at,topic_id");
    if (selectedTopicId !== "all") query = query.eq("topic_id", selectedTopicId);
    if (fromDt) query = query.gte("created_at", new Date(fromDt).toISOString());
    if (toDt) query = query.lte("created_at", new Date(toDt).toISOString());
    const { data, error } = await query;
    if (error) {
      toast.error("Could not inspect chat history.");
      return;
    }
    const needle = matchMsgText.trim().toLowerCase();
    const matched = (data ?? []).filter((m) => !needle || m.content.toLowerCase().includes(needle));
    if (!matched.length) {
      toast("No messages matched that time window or filter.");
      return;
    }
    const del = await supabase
      .from("messages")
      .delete()
      .in(
        "id",
        matched.map((m) => m.id),
      );
    if (del.error) {
      toast.error("Could not delete selected history.");
      return;
    }
    void qc.invalidateQueries({ queryKey: ["messages"] });
    toast.success(`Deleted ${matched.length} message(s) from history.`);
  }

  return (
    <div className="buddy-panel-enter flex min-h-0 flex-1 flex-col overflow-y-auto p-5 md:p-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header className="border-b pb-4">
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <Brain className="size-6 text-primary" /> Brain, Permanent Memory &amp; Advice
          </h1>
          <p className="text-sm text-muted-foreground">
            Permanent facts, calibrated advice, learnings from closed chats, universal improvements,
            study flashcards, and selective history deletion.
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <section className="space-y-4 rounded-2xl border bg-card/70 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">Memory &amp; Learning Vault</h2>
              <div className="flex flex-wrap gap-1">
                {(["ALL", "PERMANENT", "ADVICE", "CHAT_LEARNED", "UNIVERSAL"] as const).map((t) => (
                  <Button
                    key={t}
                    size="sm"
                    variant={filterTag === t ? "default" : "outline"}
                    className="h-7 px-2.5 text-xs"
                    onClick={() => setFilterTag(t)}
                  >
                    {t === "ALL"
                      ? "All"
                      : t === "PERMANENT"
                        ? "Permanent"
                        : t === "ADVICE"
                          ? "Advice"
                          : t === "CHAT_LEARNED"
                            ? "Closed Chats"
                            : "Universal"}
                  </Button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => void addMemory(e)}
              className="space-y-2 rounded-xl border bg-background/60 p-3"
            >
              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Memory category"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value as MemoryTag)}
                  className="h-9 rounded-md border bg-background px-2 text-xs font-medium"
                >
                  <option value="PERMANENT">Permanent Memory</option>
                  <option value="ADVICE">User Advice / Preference</option>
                  <option value="CHAT_LEARNED">Chat Learning</option>
                  <option value="UNIVERSAL">Universal Rule</option>
                </select>
                <Input
                  className="min-w-48 flex-1"
                  placeholder="Add permanent fact, study goal, or advice for BuddyX…"
                  value={newMemory}
                  onChange={(e) => setNewMemory(e.target.value)}
                />
                <Button type="submit" disabled={!newMemory.trim()}>
                  <Plus className="size-4" /> Save
                </Button>
              </div>
            </form>

            <div className="space-y-2">
              {filteredMemories.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start gap-2.5 rounded-xl border bg-background/60 p-3"
                >
                  <Pin className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      {m.tag}
                    </span>
                    <p className="mt-1 break-words text-sm">{m.text}</p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 shrink-0"
                    aria-label={`Delete memory ${m.text}`}
                    onClick={async () => {
                      await supabase.from("memories").delete().eq("id", m.id);
                      void qc.invalidateQueries({ queryKey: ["memories"] });
                    }}
                  >
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
              {filteredMemories.length === 0 && (
                <p className="text-sm text-muted-foreground">No memories in this category yet.</p>
              )}
            </div>
          </section>

          <section className="space-y-5">
            <div className="space-y-3 rounded-2xl border bg-card/70 p-5 shadow-sm">
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <Clock className="size-4 text-primary" /> Alarm Accuracy Calibration
              </h2>
              <p className="text-xs text-muted-foreground">
                BuddyX automatically adjusts alarm timing based on your advice (or set a buffer
                here).
              </p>
              <div className="flex items-center gap-3">
                <Label htmlFor="lead-mins" className="text-xs">
                  Remind earlier (minutes):
                </Label>
                <Input
                  id="lead-mins"
                  type="number"
                  min={0}
                  max={60}
                  className="w-24"
                  value={settings.aiCalibration.alarmLeadMinutes}
                  onChange={async (e) => {
                    const mins = Math.max(0, Math.min(60, Number(e.target.value) || 0));
                    await change({
                      data: {
                        settings: { aiCalibration: { alarmLeadMinutes: mins } },
                        undo: false,
                      },
                    });
                    void qc.invalidateQueries({ queryKey: ["workspace"] });
                  }}
                />
              </div>
              {settings.aiCalibration.universalRules.length > 0 && (
                <div className="border-t pt-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <Sparkles className="size-3.5" /> Active universal rules
                  </p>
                  <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                    {settings.aiCalibration.universalRules.slice(0, 5).map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => void deleteTimeHistory(e)}
              className="space-y-3 rounded-2xl border bg-card/70 p-5 shadow-sm"
            >
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <MessageSquareOff className="size-4 text-destructive" /> Delete Specific History
              </h2>
              <p className="text-xs text-muted-foreground">
                Delete messages by time range, topic, or matching text (you can also ask BuddyX in
                chat).
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="del-from" className="text-xs">
                    From time
                  </Label>
                  <Input
                    id="del-from"
                    type="datetime-local"
                    value={fromDt}
                    onChange={(e) => setFromDt(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="del-to" className="text-xs">
                    To time
                  </Label>
                  <Input
                    id="del-to"
                    type="datetime-local"
                    value={toDt}
                    onChange={(e) => setToDt(e.target.value)}
                  />
                </div>
              </div>
              <select
                aria-label="Filter topic for history deletion"
                value={selectedTopicId}
                onChange={(e) => setSelectedTopicId(e.target.value)}
                className="h-9 w-full rounded-md border bg-background px-2.5 text-sm"
              >
                <option value="all">All conversations</option>
                {topics.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
              <Input
                placeholder="Optional text inside messages to match…"
                value={matchMsgText}
                onChange={(e) => setMatchMsgText(e.target.value)}
              />
              <Button type="submit" variant="destructive" size="sm" className="w-full">
                Delete matching messages
              </Button>
            </form>

            <div className="space-y-3 rounded-2xl border bg-card/70 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                  <GraduationCap className="size-4 text-primary" /> Flashcards
                </h2>
                <Input
                  className="max-w-40"
                  aria-label="Flashcard subject"
                  value={activeSubject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setCardIndex(0);
                    setFlipped(false);
                  }}
                />
              </div>
              {currentCard ? (
                <div className="space-y-3 rounded-xl border bg-background/70 p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      Card {(cardIndex % deck.length) + 1} of {deck.length} · {currentCard.subject}
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-6"
                      aria-label="Delete flashcard"
                      onClick={async () => {
                        await supabase.from("flashcards").delete().eq("id", currentCard.id);
                        void qc.invalidateQueries({ queryKey: ["flashcards"] });
                      }}
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                  <p className="min-h-14 text-sm font-medium">
                    {flipped ? currentCard.answer : currentCard.question}
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setFlipped(!flipped)}>
                      {flipped ? "Show question" : "Reveal answer"}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setCardIndex((i) => i + 1);
                        setFlipped(false);
                      }}
                    >
                      Next card
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No flashcards for this subject yet. Ask BuddyX to create flashcards for any topic!
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
