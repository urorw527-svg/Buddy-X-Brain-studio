import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BuddyOrb } from "@/components/BuddyOrb";

export const OAUTH_CALLBACK_MESSAGE_TYPE = "BUDDYX_OAUTH_CALLBACK";

export const Route = createFileRoute("/auth_/callback")({
  ssr: false,
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const code = params.get("code");
    const error = params.get("error") ?? hashParams.get("error");
    const errorDescription =
      params.get("error_description") ?? hashParams.get("error_description");

    if (window.opener && window.opener !== window) {
      window.opener.postMessage(
        {
          type: OAUTH_CALLBACK_MESSAGE_TYPE,
          code,
          error,
          errorDescription,
          hash: window.location.hash,
        },
        window.location.origin,
      );
      window.close();
      return;
    }

    if (error) {
      setErrorMessage(errorDescription || error);
      return;
    }

    let active = true;
    void (async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (!active) return;
        if (sessionError) {
          setErrorMessage(sessionError.message);
          return;
        }
        if (data.session) {
          void navigate({ to: "/chat", replace: true });
          return;
        }
        if (code) {
          const { data: exchanged, error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(code);
          if (!active) return;
          if (exchangeError || !exchanged.session) {
            setErrorMessage(exchangeError?.message || "Could not complete Google sign-in.");
            return;
          }
          void navigate({ to: "/chat", replace: true });
          return;
        }
        setErrorMessage("No sign-in session was returned. Please try again.");
      } catch (err) {
        if (!active) return;
        setErrorMessage(err instanceof Error ? err.message : "Google sign-in failed.");
      }
    })();

    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 text-foreground buddy-bg">
      <div className="w-full max-w-sm rounded-3xl border bg-card/80 p-8 text-center shadow-glow backdrop-blur-xl">
        <div className="mb-4 flex justify-center">
          <BuddyOrb talking={!errorMessage} />
        </div>
        {errorMessage ? (
          <>
            <h1 className="font-display text-xl font-semibold">Sign-in didn&apos;t finish</h1>
            <p className="mt-2 break-words text-sm text-muted-foreground">{errorMessage}</p>
            <Link
              to="/auth"
              className="mt-6 inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Back to sign in
            </Link>
          </>
        ) : (
          <>
            <h1 className="font-display text-xl font-semibold">Completing sign-in…</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Connecting your BuddyX account. This window will continue automatically.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
