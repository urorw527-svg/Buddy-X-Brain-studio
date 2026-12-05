import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { changeWorkspace } from "@/lib/workspace.functions";
import type { BotGender, WorkspaceSettings } from "@/lib/workspace";
import { BuddyLogo } from "./BuddyLogo";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";

export function OnboardingModal({
  settings,
  initialName,
  onClose,
}: {
  settings: WorkspaceSettings;
  initialName: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const change = useServerFn(changeWorkspace);
  const [name, setName] = useState(initialName);
  const [className, setClassName] = useState(settings.userInfo.className);
  const [school, setSchool] = useState(settings.userInfo.school);
  const [goals, setGoals] = useState(settings.userInfo.goals);
  const [preferredLanguage, setPreferredLanguage] = useState(settings.userInfo.preferredLanguage);
  const [botGender, setBotGender] = useState<BotGender>(settings.botGender);
  const [busy, setBusy] = useState(false);

  async function skip() {
    setBusy(true);
    try {
      await change({
        data: { settings: { userInfo: { onboardingDone: true } }, undo: false },
      });
      await qc.invalidateQueries({ queryKey: ["workspace"] });
      onClose();
    } catch {
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await supabase.auth.getUser();
      if (data.user && name.trim()) {
        await supabase.from("profiles").upsert({
          id: data.user.id,
          name: name.trim(),
          nickname: name.trim().split(" ")[0] ?? name.trim(),
        });
      }
      await change({
        data: {
          settings: {
            botGender,
            userInfo: {
              className: className.trim(),
              school: school.trim(),
              goals: goals.trim(),
              preferredLanguage: preferredLanguage.trim(),
              onboardingDone: true,
            },
          },
          undo: false,
        },
      });
      await qc.invalidateQueries();
      toast.success("BuddyX personalized for you!");
      onClose();
    } catch {
      toast.error("Could not save details right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="buddy-panel-enter w-full max-w-lg rounded-2xl border border-primary/30 bg-card p-6 shadow-glow">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <BuddyLogo state="listening" size={44} />
            <div>
              <h2 id="onboarding-title" className="font-display text-xl font-semibold">
                Personalize BuddyX (Optional)
              </h2>
              <p className="text-xs text-muted-foreground">
                Share a few optional details so study tips, alarms, and plans fit you accurately.
              </p>
            </div>
          </div>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Skip personalization"
            onClick={() => void skip()}
          >
            <X className="size-4" />
          </Button>
        </div>

        <form className="mt-5 space-y-3" onSubmit={(e) => void save(e)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ob-name">Your name</Label>
              <Input
                id="ob-name"
                placeholder="e.g. Alex"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ob-class">Class / Grade / Role</Label>
              <Input
                id="ob-class"
                placeholder="e.g. Class 11 / CSE 2nd Year"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ob-school">School / College / Workplace</Label>
              <Input
                id="ob-school"
                placeholder="Optional"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ob-lang">Preferred language</Label>
              <Input
                id="ob-lang"
                placeholder="English, Bangla, Banglish…"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="ob-goals">Study or daily goals</Label>
            <Textarea
              id="ob-goals"
              rows={2}
              placeholder="e.g. Improve math, wake up at 6 AM, daily revision"
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>BuddyX voice & humanoid style</Label>
            <div className="grid grid-cols-3 gap-2">
              {(["neutral", "male", "female"] as const).map((g) => (
                <Button
                  key={g}
                  type="button"
                  size="sm"
                  variant={botGender === g ? "default" : "outline"}
                  onClick={() => setBotGender(g)}
                >
                  {g === "neutral" ? "Neutral" : g === "male" ? "Male" : "Female"}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void skip()}>
              Skip for now
            </Button>
            <Button type="submit" disabled={busy}>
              <Sparkles className="size-4" /> Save & continue
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
