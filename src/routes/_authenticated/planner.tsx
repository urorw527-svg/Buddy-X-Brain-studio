import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Pause, Play, Plus, RotateCcw, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { readAloud } from "@/components/WorkspacePanels";
import { supabase } from "@/integrations/supabase/client";
import { sendToBuddy } from "@/lib/buddy.functions";
import { assembleDaySchedule } from "@/lib/planner.functions";

export const Route = createFileRoute("/_authenticated/planner")({
  head: () => ({ meta: [{ title: "Smart Planner — BuddyX" }] }),
  component: PlannerPage,
});

function PlannerPage() {
  const qc = useQueryClient();
  const assemble = useServerFn(assembleDaySchedule);
  const send = useServerFn(sendToBuddy);

  const [day, setDay] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [works, setWorks] = useState("");
  const [createReminders, setCreateReminders] = useState(true);
  const [summary, setSummary] = useState<string | null>(null);
  const [manualTitle, setManualTitle] = useState("");
  const [adjustPrompt, setAdjustPrompt] = useState("");

  const tasks = useQuery({
    queryKey: ["planner", day],
    queryFn: async () => {
      const r = await supabase.from("planner_tasks").select("*").eq("day", day).order("created_at");
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const assembleMut = useMutation({
    mutationFn: () =>
      assemble({
        data: {
          works: works.trim(),
          day,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          createReminders,
        },
      }),
    onSuccess: async (res) => {
      setWorks("");
      setSummary(res.summary);
      await qc.invalidateQueries({ queryKey: ["planner"] });
      await qc.invalidateQueries({ queryKey: ["planner-overview"] });
      await qc.invalidateQueries({ queryKey: ["reminders"] });
      toast.success(
        `Assembled ${res.tasks.length} tasks${
          res.remindersCreated ? ` and ${res.remindersCreated} alarms` : ""
        }!`,
      );
    },
    onError: () => toast.error("Could not auto-assemble schedule right now."),
  });

  const adjustMut = useMutation({
    mutationFn: (instruction: string) =>
      send({
        data: {
          text: `Update or delete my planner tasks and reminders for ${day} as requested: ${instruction}`,
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
          topicId: null,
        },
      }),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAdjustPrompt("");
      setSummary(res.reply);
      await qc.invalidateQueries();
      toast.success("Schedule updated by BuddyX.");
    },
    onError: () => toast.error("Could not update schedule."),
  });

  return (
    <div className="buddy-panel-enter flex min-h-0 flex-1 flex-col overflow-y-auto p-5 md:p-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold">Smart Auto-Planner</h1>
            <p className="text-sm text-muted-foreground">
              Tell BuddyX what work you have — AI auto-assembles your schedule &amp; reminders and
              edits them whenever you ask.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="planner-day" className="text-xs text-muted-foreground">
              Date
            </Label>
            <Input
              id="planner-day"
              type="date"
              className="w-40"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border bg-card/70 p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Wand2 className="size-4 text-primary" /> Auto-assemble schedule
            </h2>
            <Textarea
              rows={4}
              placeholder="List the works you have today or tomorrow… e.g. Finish physics lab report, 1h coding practice, buy groceries at 5pm, revise math chapter 4"
              aria-label="List of works to schedule"
              value={works}
              onChange={(e) => setWorks(e.target.value)}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={createReminders}
                onChange={(e) => setCreateReminders(e.target.checked)}
              />
              Automatically set alarms &amp; reminders for scheduled slots
            </label>
            <Button
              disabled={assembleMut.isPending || !works.trim()}
              onClick={() => assembleMut.mutate()}
              className="w-full"
            >
              <Sparkles className="size-4" />
              {assembleMut.isPending ? "Assembling your schedule…" : "Auto-assemble my schedule"}
            </Button>

            {summary && (
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm">
                <p className="font-medium text-primary">BuddyX plan summary</p>
                <p className="mt-1 text-muted-foreground">{summary}</p>
              </div>
            )}

            <div className="border-t pt-4">
              <Label htmlFor="adjust-plan" className="text-xs text-muted-foreground">
                Ask BuddyX to change or delete items in this schedule
              </Label>
              <div className="mt-1.5 flex gap-2">
                <Input
                  id="adjust-plan"
                  placeholder="e.g. Move math to 9 PM and delete groceries"
                  value={adjustPrompt}
                  onChange={(e) => setAdjustPrompt(e.target.value)}
                />
                <Button
                  variant="outline"
                  disabled={adjustMut.isPending || !adjustPrompt.trim()}
                  onClick={() => adjustMut.mutate(adjustPrompt.trim())}
                >
                  Apply
                </Button>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div className="space-y-3 rounded-2xl border bg-card/70 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">Tasks for {day}</h2>
                <span className="text-xs text-muted-foreground">
                  {tasks.data?.filter((t) => t.done).length ?? 0} / {tasks.data?.length ?? 0} done
                </span>
              </div>

              <form
                className="flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!manualTitle.trim()) return;
                  const r = await supabase
                    .from("planner_tasks")
                    .insert({ title: manualTitle.trim(), day });
                  if (r.error) toast.error("Could not add task.");
                  else {
                    setManualTitle("");
                    void qc.invalidateQueries({ queryKey: ["planner"] });
                    void qc.invalidateQueries({ queryKey: ["planner-overview"] });
                  }
                }}
              >
                <Input
                  placeholder="Add single task manually…"
                  aria-label="New task"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                />
                <Button
                  size="icon"
                  type="submit"
                  disabled={!manualTitle.trim()}
                  aria-label="Add task"
                >
                  <Plus className="size-4" />
                </Button>
              </form>

              <div className="space-y-1.5">
                {tasks.data?.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-2 rounded-xl border bg-background/60 px-3 py-2"
                  >
                    <Button
                      size="icon"
                      variant={t.done ? "secondary" : "outline"}
                      className="size-7 shrink-0"
                      aria-label={`${t.done ? "Reopen" : "Complete"} ${t.title}`}
                      onClick={async () => {
                        await supabase
                          .from("planner_tasks")
                          .update({ done: !t.done })
                          .eq("id", t.id);
                        void qc.invalidateQueries({ queryKey: ["planner"] });
                        void qc.invalidateQueries({ queryKey: ["planner-overview"] });
                      }}
                    >
                      <Check className={`size-3.5 ${t.done ? "" : "opacity-30"}`} />
                    </Button>
                    <span
                      className={`min-w-0 flex-1 break-words text-sm ${
                        t.done ? "text-muted-foreground line-through" : ""
                      }`}
                    >
                      {t.title}
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 shrink-0"
                      aria-label={`Delete task ${t.title}`}
                      onClick={async () => {
                        await supabase.from("planner_tasks").delete().eq("id", t.id);
                        void qc.invalidateQueries({ queryKey: ["planner"] });
                        void qc.invalidateQueries({ queryKey: ["planner-overview"] });
                      }}
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                ))}
                {tasks.data?.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No tasks for this date yet. List your works on the left to auto-assemble!
                  </p>
                )}
              </div>
            </div>

            <FocusTimer />
          </section>
        </div>
      </div>
    </div>
  );
}

function FocusTimer() {
  const [minutes, setMinutes] = useState(25);
  const [remaining, setRemaining] = useState(1500);
  const [running, setRunning] = useState(false);
  const deadline = useRef(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        setRunning(false);
        toast.success("Focus session complete");
        readAloud("Your focus session is complete. Time for a break.");
      }
    }, 250);
    return () => clearInterval(id);
  }, [running]);

  return (
    <div className="space-y-3 rounded-2xl border bg-card/70 p-5 shadow-sm">
      <h3 className="text-sm font-semibold">Focus timer</h3>
      <div className="font-display text-4xl font-semibold tabular-nums">
        {Math.floor(remaining / 60)
          .toString()
          .padStart(2, "0")}
        :{(remaining % 60).toString().padStart(2, "0")}
      </div>
      <div className="flex items-center gap-2">
        <Input
          aria-label="Focus minutes"
          type="number"
          min={1}
          max={180}
          value={minutes}
          disabled={running}
          className="w-20"
          onChange={(e) => {
            const n = Math.max(1, Math.min(180, Number(e.target.value) || 1));
            setMinutes(n);
            setRemaining(n * 60);
          }}
        />
        <Button
          size="icon"
          aria-label={running ? "Pause focus" : "Start focus"}
          onClick={() => {
            if (!running) deadline.current = Date.now() + remaining * 1000;
            setRunning(!running);
          }}
        >
          {running ? <Pause className="size-4" /> : <Play className="size-4" />}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Reset focus"
          onClick={() => {
            setRunning(false);
            setRemaining(minutes * 60);
          }}
        >
          <RotateCcw className="size-4" />
        </Button>
      </div>
    </div>
  );
}
