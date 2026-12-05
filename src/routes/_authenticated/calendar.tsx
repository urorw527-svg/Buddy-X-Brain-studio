import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Bell, Check, ChevronLeft, ChevronRight, Clock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { defaultSettings, settingsSchema } from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({ meta: [{ title: "Calendar & Alarms — BuddyX" }] }),
  component: CalendarPage,
});

function CalendarPage() {
  const qc = useQueryClient();
  const [cursorMonth, setCursorMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState(() => new Date());
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [recurrence, setRecurrence] = useState<"once" | "daily" | "weekly">("once");
  const [saving, setSaving] = useState(false);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      const r = await supabase.from("workspace_settings").select("settings").maybeSingle();
      if (r.error) throw r.error;
      return settingsSchema.parse(r.data?.settings ?? defaultSettings);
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

  const selectedDayStr = format(selectedDay, "yyyy-MM-dd");
  const dayTasks = useQuery({
    queryKey: ["planner", selectedDayStr],
    queryFn: async () => {
      const r = await supabase
        .from("planner_tasks")
        .select("*")
        .eq("day", selectedDayStr)
        .order("created_at");
      if (r.error) throw r.error;
      return r.data;
    },
  });

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorMonth));
    const end = endOfWeek(endOfMonth(cursorMonth));
    return eachDayOfInterval({ start, end });
  }, [cursorMonth]);

  const leadMinutes = workspace.data?.aiCalibration.alarmLeadMinutes ?? 0;

  async function addReminder(e: React.FormEvent) {
    e.preventDefault();
    const date = new Date(due);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      toast.error("Choose a future reminder time.");
      return;
    }
    setSaving(true);
    const r = await supabase
      .from("reminders")
      .insert({ title: title.trim(), due_at: date.toISOString(), recurrence });
    setSaving(false);
    if (r.error) {
      toast.error("Could not save alarm.");
      return;
    }
    setTitle("");
    setDue("");
    void qc.invalidateQueries({ queryKey: ["reminders"] });
    toast.success("Alarm set!");
  }

  async function nudgeReminder(id: string, currentIso: string, minutesDelta: number) {
    const nextIso = new Date(new Date(currentIso).getTime() + minutesDelta * 60_000).toISOString();
    const r = await supabase.from("reminders").update({ due_at: nextIso }).eq("id", id);
    if (r.error) toast.error("Could not reschedule alarm.");
    else {
      void qc.invalidateQueries({ queryKey: ["reminders"] });
      toast.success("Alarm time updated.");
    }
  }

  async function deleteReminder(id: string) {
    const r = await supabase.from("reminders").delete().eq("id", id);
    if (r.error) toast.error("Could not delete alarm.");
    else {
      void qc.invalidateQueries({ queryKey: ["reminders"] });
      toast.success("Alarm deleted.");
    }
  }

  const dayReminders = (reminders.data ?? []).filter((r) =>
    isSameDay(new Date(r.due_at), selectedDay),
  );

  return (
    <div className="buddy-panel-enter flex min-h-0 flex-1 flex-col overflow-y-auto p-5 md:p-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold">Calendar &amp; Alarms</h1>
            <p className="text-sm text-muted-foreground">
              Interactive schedule view, direct alarms, and calibrated lead timing.
              {leadMinutes > 0 && ` (Calibrated: ${leadMinutes}m early buffer)`}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              if (!("Notification" in window)) {
                toast.error("Notifications are unavailable here.");
                return;
              }
              const res = await Notification.requestPermission();
              toast(res === "granted" ? "Browser notifications enabled" : "Permission not granted");
            }}
          >
            <Bell className="size-4" /> Enable notifications
          </Button>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <section className="rounded-2xl border bg-card/70 p-4 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {format(cursorMonth, "MMMM yyyy")}
              </h2>
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Previous month"
                  onClick={() => setCursorMonth((m) => subMonths(m, 1))}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const today = new Date();
                    setCursorMonth(startOfMonth(today));
                    setSelectedDay(today);
                  }}
                >
                  Today
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Next month"
                  onClick={() => setCursorMonth((m) => addMonths(m, 1))}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1.5">
              {days.map((day) => {
                const count = (reminders.data ?? []).filter((r) =>
                  isSameDay(new Date(r.due_at), day),
                ).length;
                const active = isSameDay(day, selectedDay);
                const today = isSameDay(day, new Date());
                const inMonth = isSameMonth(day, cursorMonth);
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`flex min-h-14 flex-col items-center justify-between rounded-xl border p-1.5 text-sm transition-all ${
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : today
                          ? "border-primary/60 bg-primary/10"
                          : "border-border/60 bg-background/60 hover:bg-accent/60"
                    } ${!inMonth ? "opacity-45" : ""}`}
                  >
                    <span className="font-medium">{format(day, "d")}</span>
                    {count > 0 && (
                      <span
                        className={`rounded-full px-1.5 text-[10px] font-semibold ${
                          active ? "bg-primary-foreground/20" : "bg-primary/20 text-primary"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 border-t pt-4">
              <h3 className="text-sm font-semibold">
                {format(selectedDay, "EEEE, MMM d")} · {dayReminders.length} alarm(s),{" "}
                {dayTasks.data?.length ?? 0} task(s)
              </h3>
              <div className="mt-2 space-y-2">
                {dayReminders.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-xl border bg-background/60 px-3 py-2 text-sm"
                  >
                    <span className="truncate font-medium">{r.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(r.due_at).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
                {dayTasks.data?.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-dashed px-3 py-2 text-sm text-muted-foreground"
                  >
                    <span className={t.done ? "line-through" : ""}>{t.title}</span>
                    <span className="text-[11px]">{t.done ? "Done" : "Planner"}</span>
                  </div>
                ))}
                {dayReminders.length === 0 && (dayTasks.data?.length ?? 0) === 0 && (
                  <p className="text-xs text-muted-foreground">Nothing scheduled for this date.</p>
                )}
              </div>
            </div>
          </section>

          <section className="space-y-5">
            <form
              onSubmit={(e) => void addReminder(e)}
              className="space-y-3 rounded-2xl border bg-card/70 p-4 shadow-sm"
            >
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <Plus className="size-4 text-primary" /> Set direct alarm
              </h2>
              <div className="space-y-1.5">
                <Label htmlFor="cal-title">Title</Label>
                <Input
                  id="cal-title"
                  placeholder="e.g. Wake up, Physics mock test"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cal-due">Date &amp; time</Label>
                  <Input
                    id="cal-due"
                    type="datetime-local"
                    required
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cal-rec">Repeat</Label>
                  <select
                    id="cal-rec"
                    value={recurrence}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "once" || v === "daily" || v === "weekly") setRecurrence(v);
                    }}
                    className="h-9 w-full rounded-md border bg-background px-2.5 text-sm"
                  >
                    <option value="once">Once</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
              </div>
              <Button type="submit" disabled={saving || !title.trim()} className="w-full">
                Set alarm now
              </Button>
            </form>

            <div className="space-y-2 rounded-2xl border bg-card/70 p-4 shadow-sm">
              <h2 className="font-display text-lg font-semibold">All upcoming alarms</h2>
              {(reminders.data ?? []).map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b py-2.5 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.title}</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="size-3" />
                      {new Date(r.due_at).toLocaleString()} · {r.recurrence}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => void nudgeReminder(r.id, r.due_at, 15)}
                    >
                      +15m
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={`Mark ${r.title} done`}
                      onClick={async () => {
                        await supabase.from("reminders").update({ done: true }).eq("id", r.id);
                        void qc.invalidateQueries({ queryKey: ["reminders"] });
                      }}
                    >
                      <Check className="size-4 text-primary" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={`Delete ${r.title}`}
                      onClick={() => void deleteReminder(r.id)}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
              {(reminders.data?.length ?? 0) === 0 && (
                <p className="text-sm text-muted-foreground">No upcoming alarms set.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
