import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BuddyLogo } from "@/components/BuddyLogo";

const OAUTH_CALLBACK_MESSAGE_TYPE = "BUDDYX_OAUTH_CALLBACK";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — BuddyX" },
      { name: "description", content: "Sign in to BuddyX, your adaptive AI companion." },
      { property: "og:title", content: "Sign in — BuddyX" },
      { property: "og:description", content: "Your AI best friend that learns and remembers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();
  const popupWatchRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => {
    const handleMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as {
        type?: string;
        code?: string | null;
        error?: string | null;
        errorDescription?: string | null;
        hash?: string;
      } | null;
      if (!payload || payload.type !== OAUTH_CALLBACK_MESSAGE_TYPE) return;

      if (popupWatchRef.current) {
        clearInterval(popupWatchRef.current);
        popupWatchRef.current = undefined;
      }

      if (payload.error) {
        setGoogleBusy(false);
        toast.error(payload.errorDescription || payload.error || "Google sign-in failed");
        return;
      }

      void (async () => {
        try {
          if (payload.code) {
            const { data, error } = await supabase.auth.exchangeCodeForSession(payload.code);
            if (error || !data.session) {
              toast.error(error?.message || "Could not complete Google sign-in");
              return;
            }
            void navigate({ to: "/chat", replace: true });
            return;
          }

          if (payload.hash) {
            const hashParams = new URLSearchParams(payload.hash.replace(/^#/, ""));
            const accessToken = hashParams.get("access_token");
            const refreshToken = hashParams.get("refresh_token");
            if (accessToken && refreshToken) {
              const { error } = await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });
              if (error) {
                toast.error(error.message || "Could not complete Google sign-in");
                return;
              }
              void navigate({ to: "/chat", replace: true });
              return;
            }
          }

          toast.error(
            "Google sign-in did not return a session. Try email sign-in or open the app in a new tab.",
          );
        } finally {
          setGoogleBusy(false);
        }
      })();
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      if (popupWatchRef.current) clearInterval(popupWatchRef.current);
    };
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    if (mode === "up") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin, data: { name } },
      });
      if (error) toast.error(error.message);
      else if (data.session) void navigate({ to: "/chat", replace: true });
      else setSent(true);
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) toast.error(error.message);
      else void navigate({ to: "/chat", replace: true });
    }
    setBusy(false);
  }

  async function google() {
    setGoogleBusy(true);
    const inIframe = window.self !== window.top;
    const redirectTo = `${window.location.origin}/auth/callback`;

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: inIframe,
      },
    });

    if (error) {
      setGoogleBusy(false);
      toast.error(error.message || "Google sign-in failed");
      return;
    }

    if (inIframe) {
      if (!data?.url) {
        setGoogleBusy(false);
        toast.error("Could not start Google sign-in.");
        return;
      }
      const width = 520;
      const height = 660;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open(
        data.url,
        "buddyx_google_oauth",
        `width=${width},height=${height},left=${left},top=${top},popup=yes`,
      );
      if (!popup) {
        setGoogleBusy(false);
        toast.error("Please allow pop-ups in your browser to sign in with Google.");
        return;
      }
      if (popupWatchRef.current) clearInterval(popupWatchRef.current);
      popupWatchRef.current = setInterval(() => {
        if (popup.closed) {
          clearInterval(popupWatchRef.current);
          popupWatchRef.current = undefined;
          setGoogleBusy(false);
        }
      }, 400);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center px-4 buddy-bg">
      <div className="buddy-panel-enter w-full max-w-sm rounded-3xl border bg-card/85 p-8 shadow-glow backdrop-blur-xl">
        <div className="mb-6 flex items-center gap-3">
          <BuddyLogo state="listening" size={44} />
          <div>
            <h1 className="font-display text-2xl font-bold">BuddyX</h1>
            <p className="text-xs text-muted-foreground">
              Co-founded with Tausif · AI that adapts.
            </p>
          </div>
        </div>
        {sent ? (
          <p className="text-sm">
            Check your email to confirm your account, then come back and sign in.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {mode === "up" && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Your name</Label>
                <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button className="w-full" disabled={busy || googleBusy}>
              {mode === "up" ? "Create account" : "Sign in"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || googleBusy}
              className="w-full border-[#747775] bg-[#FFFFFF] text-[#1F1F1F] hover:bg-[#f2f2f2]"
              onClick={google}
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.170 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.160-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.490-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              {googleBusy ? "Signing in with Google…" : "Continue with Google"}
            </Button>
            <button
              type="button"
              className="w-full text-sm text-muted-foreground hover:text-foreground"
              onClick={() => setMode(mode === "in" ? "up" : "in")}
            >
              {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
