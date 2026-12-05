import { useEffect, useRef, useState } from "react";
import {
  createFileRoute,
  isRedirect,
  Link,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Brain,
  CalendarDays,
  Folder,
  FolderOpen,
  ListTodo,
  LogOut,
  Menu,
  MessageSquare,
  Phone,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BuddyLogo } from "@/components/BuddyLogo";
import { OnboardingModal } from "@/components/OnboardingModal";
import { Button } from "@/components/ui/button";
import { useBuddyVoice } from "@/contexts/LiveVoiceContext";
import { supabase } from "@/integrations/supabase/client";
import { applyThemeMood } from "@/lib/theme";
import { defaultSettings, nextReminder, settingsSchema } from "@/lib/workspace";

function AuthPendingShell() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 text-foreground buddy-bg">
      <div className="flex flex-col items-center gap-3 text-center">
        <BuddyLogo state="thinking" size={48} />
        <p className="text-sm text-muted-foreground">Loading BuddyX…</p>
      </div>
    </main>
  );
}

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.2, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.28);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.28);
    });
    setTimeout(() => void ctx.close(), 1500);
  } catch {
    // ignore audio block
  }
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw redirect({ to: "/auth" });
    } catch (error) {
      if (isRedirect(error)) throw error;
      throw redirect({ to: "/auth" });
    }
  },
  pendingComponent: AuthPendingShell,
  component: AuthenticatedShell,
});

const navItems = [
  { to: "/chat", label: "Assistant & Chats", icon: MessageSquare },
  { to: "/calendar", label: "Calendar & Alarms", icon: CalendarDays },
  { to: "/planner", label: "Smart Planner", icon: ListTodo },
  { to: "/files", label: "Files & Folders", icon: Folder },
  { to: "/brain", label: "Brain & Memory", icon: Brain },
  { to: "/settings", label: "Settings & Moods", icon: Settings },
] as const;

function AuthenticatedShell() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const voiceCtx = useBuddyVoice();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const alarming = useRef(false);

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

  const folders = useQuery({
    queryKey: ["folders"],
    queryFn: async () => {
      const r = await supabase.from("folders").select("id,name").order("name");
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

  const settings = workspace.data ?? defaultSettings;
  const displayName = profile.data?.nickname || profile.data?.name || "friend";
  const founderName = profile.data?.name || displayName;

  const { setAvatarGender } = voiceCtx;

  useEffect(() => {
    applyThemeMood(settings.theme);
    setAvatarGender(settings.botGender);
  }, [settings.theme, settings.botGender, setAvatarGender]);

  useEffect(() => {
    const id = setInterval(async () => {
      if (alarming.current) return;
      alarming.current = true;
      try {
        for (const r of reminders.data ?? []) {
          if (new Date(r.due_at).getTime() > Date.now()) continue;
          const next = nextReminder(r.due_at, r.recurrence);
          const result = await supabase
            .from("reminders")
            .update(next ? { due_at: next } : { done: true })
            .eq("id", r.id)
            .eq("due_at", r.due_at)
            .eq("done", false)
            .select("id");
          if (result.error || !result.data?.length) continue;
          beep();
          toast.success(`Alarm: ${r.title}`, { duration: 20000 });
          if ("Notification" in window && Notification.permission === "granted") {
            new Notification("BuddyX reminder", { body: r.title });
          }
          void qc.invalidateQueries({ queryKey: ["reminders"] });
        }
      } finally {
        alarming.current = false;
      }
    }, 5000);
    return () => clearInterval(id);
  }, [reminders.data, qc]);

  async function signOut() {
    voiceCtx.stopVoice();
    await supabase.auth.signOut();
    await qc.cancelQueries();
    qc.clear();
    void navigate({ to: "/auth", replace: true });
  }

  const showOnboarding =
    workspace.isSuccess && !settings.userInfo.onboardingDone && !onboardingDismissed;

  return (
    <div
      className={`assistant-shell ${settings.side === "right" ? "assistant-shell-right" : ""} ${
        settings.compact ? "assistant-compact" : ""
      }`}
    >
      {drawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-background/80 backdrop-blur-xs md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside className={`assistant-sidebar ${drawerOpen ? "assistant-sidebar-open" : ""}`}>
        <div className="flex items-center justify-between border-b px-4 py-4">
          <Link
            to="/chat"
            onClick={() => setDrawerOpen(false)}
            className="flex items-center gap-3 rounded-xl transition-opacity hover:opacity-90"
          >
            <BuddyLogo state={voiceCtx.avatarState} size={40} />
            <div>
              <p className="font-display text-lg font-semibold leading-tight">BuddyX</p>
              <p className="text-[11px] text-muted-foreground">Personal AI companion</p>
            </div>
          </Link>
          <Button
            className="md:hidden"
            size="icon"
            variant="ghost"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
          >
            <X className="size-4" />
          </Button>
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3" aria-label="Workspace pages">
          {navItems.map((item) => {
            const active =
              item.to === "/files"
                ? pathname.startsWith("/files")
                : pathname === item.to || pathname.startsWith(`${item.to}/`);
            const Icon = item.icon;
            return (
              <div key={item.to}>
                <Link
                  to={item.to}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-foreground/85 hover:bg-accent/70 hover:text-accent-foreground"
                  }`}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>

                {item.to === "/files" && (folders.data?.length ?? 0) > 0 && (
                  <div className="mt-1 ml-4 space-y-0.5 border-l pl-2.5">
                    {folders.data?.map((folder) => {
                      const folderActive = pathname === `/files/${folder.id}`;
                      return (
                        <Link
                          key={folder.id}
                          to="/files/$folderId"
                          params={{ folderId: folder.id }}
                          onClick={() => setDrawerOpen(false)}
                          className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                            folderActive
                              ? "bg-accent font-semibold text-primary"
                              : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                          }`}
                        >
                          <FolderOpen className="size-3.5 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="space-y-2 border-t p-3">
          {voiceCtx.canStart ? (
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-start"
              onClick={() => {
                voiceCtx.startVoice();
                setDrawerOpen(false);
              }}
            >
              <Phone className="size-3.5 text-primary" /> Talk with BuddyX
            </Button>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-primary">
                <Sparkles className="size-3.5 animate-pulse" /> Voice active
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-xs"
                onClick={voiceCtx.pauseVoice}
              >
                Pause
              </Button>
            </div>
          )}

          <div className="rounded-xl bg-muted/60 px-3 py-2 text-[11px] leading-snug text-muted-foreground">
            <span className="font-semibold text-foreground">Founders:</span> {founderName} &amp;
            Tausif
          </div>

          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{displayName}</p>
              {settings.userInfo.className && (
                <p className="truncate text-[11px] text-muted-foreground">
                  {settings.userInfo.className}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => void signOut()}
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </aside>

      <div className="assistant-main">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-card/70 px-3 py-2.5 md:hidden">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu className="size-5" />
            </Button>
            <BuddyLogo state={voiceCtx.avatarState} size={30} />
            <span className="font-display text-base font-semibold">BuddyX</span>
          </div>
          {voiceCtx.canStart && (
            <Button size="sm" variant="outline" onClick={voiceCtx.startVoice}>
              <Phone className="size-3.5" /> Talk
            </Button>
          )}
        </div>

        <Outlet />
      </div>

      {showOnboarding && (
        <OnboardingModal
          settings={settings}
          initialName={profile.data?.name ?? ""}
          onClose={() => setOnboardingDismissed(true)}
        />
      )}
    </div>
  );
}
