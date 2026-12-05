import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Award, Palette, Sparkles, Undo2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { BuddyAvatar } from "@/components/BuddyAvatar";
import { BuddyLogo } from "@/components/BuddyLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { THEME_MOODS } from "@/lib/theme";
import { changeWorkspace } from "@/lib/workspace.functions";
import {
  defaultSettings,
  settingsSchema,
  type BotGender,
  type WorkspaceSettings,
} from "@/lib/workspace";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings, Themes & Founders — BuddyX" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const change = useServerFn(changeWorkspace);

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

  const settings = workspace.data ?? defaultSettings;

  const [name, setName] = useState("");
  const [nickname, setNickname] = useState("");
  const [className, setClassName] = useState("");
  const [school, setSchool] = useState("");
  const [goals, setGoals] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(profile.data?.name ?? "");
    setNickname(profile.data?.nickname ?? "");
  }, [profile.data]);

  useEffect(() => {
    setClassName(settings.userInfo.className);
    setSchool(settings.userInfo.school);
    setGoals(settings.userInfo.goals);
    setPreferredLanguage(settings.userInfo.preferredLanguage);
  }, [settings.userInfo]);

  async function updateWorkspace(patch: Partial<WorkspaceSettings>) {
    try {
      await change({ data: { settings: patch, undo: false } });
      await qc.invalidateQueries({ queryKey: ["workspace"] });
      toast.success("Preferences updated");
    } catch {
      toast.error("Could not update preferences.");
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        const r = await supabase
          .from("profiles")
          .upsert({ id: data.user.id, name: name.trim(), nickname: nickname.trim() });
        if (r.error) throw r.error;
      }
      await change({
        data: {
          settings: {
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
      toast.success("Profile & personal context saved!");
    } catch {
      toast.error("Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  const founderOwner = profile.data?.name || profile.data?.nickname || "You";

  return (
    <div className="buddy-panel-enter flex min-h-0 flex-1 flex-col overflow-y-auto p-5 md:p-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <header className="border-b pb-4">
          <h1 className="font-display text-2xl font-semibold">
            Settings, Theme Moods &amp; Persona
          </h1>
          <p className="text-sm text-muted-foreground">
            Customize theme mood, switch BuddyX’s humanoid voice/appearance, and tailor personal
            info.
          </p>
        </header>

        <section className="space-y-4 rounded-2xl border bg-card/70 p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Palette className="size-4 text-primary" /> Theme moods
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {THEME_MOODS.map((mood) => {
              const selected = settings.theme === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  onClick={() => void updateWorkspace({ theme: mood.id })}
                  className={`flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-all ${
                    selected
                      ? "border-primary bg-primary/15 ring-2 ring-primary/40"
                      : "bg-background/60 hover:bg-accent/60"
                  }`}
                >
                  <span
                    className="size-6 rounded-full border border-white/20 shadow-sm"
                    style={{ background: mood.swatch }}
                  />
                  <span className="text-sm font-semibold">{mood.label}</span>
                  <span className="text-[11px] leading-snug text-muted-foreground">
                    {mood.description}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border bg-card/70 p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <Sparkles className="size-4 text-primary" /> Humanoid Bot Persona
            </h2>
            <div className="flex flex-col items-center rounded-2xl border bg-background/60 p-4">
              <BuddyAvatar state="speaking" gender={settings.botGender} className="!h-44 !w-44" />
              <div className="mt-3 grid w-full grid-cols-3 gap-2">
                {(["neutral", "male", "female"] as BotGender[]).map((g) => (
                  <Button
                    key={g}
                    variant={settings.botGender === g ? "default" : "outline"}
                    size="sm"
                    onClick={() => void updateWorkspace({ botGender: g })}
                  >
                    {g === "neutral" ? "Neutral" : g === "male" ? "Male" : "Female"}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t pt-4">
              <Label>Layout &amp; Player</Label>
              <div className="flex gap-2">
                {(["left", "right"] as const).map((side) => (
                  <Button
                    key={side}
                    variant={settings.side === side ? "default" : "outline"}
                    size="sm"
                    onClick={() => void updateWorkspace({ side })}
                  >
                    Sidebar {side}
                  </Button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settings.compact}
                  onChange={(e) => void updateWorkspace({ compact: e.target.checked })}
                />
                Compact sidebar
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settings.avatar}
                  onChange={(e) => void updateWorkspace({ avatar: e.target.checked })}
                />
                Show animated humanoid BuddyX stage
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settings.playerSize === "large"}
                  onChange={(e) =>
                    void updateWorkspace({ playerSize: e.target.checked ? "large" : "normal" })
                  }
                />
                Large audio/video player
              </label>
              <Button
                variant="outline"
                className="w-full"
                onClick={async () => {
                  await change({ data: { undo: true } });
                  await qc.invalidateQueries({ queryKey: ["workspace"] });
                  toast.success("Previous layout restored.");
                }}
              >
                <Undo2 className="size-4" /> Undo layout change
              </Button>
            </div>
          </section>

          <section className="space-y-4">
            <form
              onSubmit={(e) => void saveProfile(e)}
              className="space-y-3 rounded-2xl border bg-card/70 p-5 shadow-sm"
            >
              <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                <UserCheck className="size-4 text-primary" /> Personal &amp; Study Profile
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="set-name">Full name</Label>
                  <Input
                    id="set-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="set-nick">Nickname</Label>
                  <Input
                    id="set-nick"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="set-class">Class / Grade / Major</Label>
                  <Input
                    id="set-class"
                    placeholder="Optional"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="set-school">School / College</Label>
                  <Input
                    id="set-school"
                    placeholder="Optional"
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="set-lang">Preferred language</Label>
                <Input
                  id="set-lang"
                  placeholder="English, Bangla, Banglish…"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="set-goals">Goals &amp; interests</Label>
                <Textarea
                  id="set-goals"
                  rows={2}
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={busy}>
                Save profile &amp; context
              </Button>
            </form>

            <div className="flex items-center gap-4 rounded-2xl border border-primary/30 bg-card/80 p-5 shadow-glow">
              <BuddyLogo state="speaking" size={56} />
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
                  <Award className="size-3.5" /> Founders of BuddyX
                </p>
                <h3 className="font-display text-lg font-semibold">{founderOwner} &amp; Tausif</h3>
                <p className="text-xs text-muted-foreground">
                  Co-Created &amp; Founded to build a truly personal, voice-first, adaptive AI
                  companion for study, daily life, and creativity.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
