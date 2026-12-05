import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { useWakeWord } from "@/hooks/use-wake-word";
import { voiceUsage } from "@/lib/wake-word";
import type { BotGender, BuddyAction } from "@/lib/workspace";

export type VoiceCaption = {
  role: "user" | "assistant";
  text: string;
  start: number;
  end: number;
};

export type BuddyAvatarState = "ready" | "listening" | "thinking" | "speaking";

export type ActiveMedia = {
  query: string;
  media: "video" | "music";
  url: string;
};

type LiveVoiceContextValue = {
  voice: ReturnType<typeof useLiveVoice>;
  wake: ReturnType<typeof useWakeWord>;
  captions: VoiceCaption[];
  draft: string | null;
  setDraft: (draft: string | null) => void;
  usage: number | null;
  thinking: boolean;
  ttsSpeaking: boolean;
  paused: boolean;
  activeMedia: ActiveMedia | null;
  setActiveMedia: (media: ActiveMedia | null) => void;
  consent: boolean;
  setConsent: (open: boolean) => void;
  avatarState: BuddyAvatarState;
  avatarGender: BotGender;
  setAvatarGender: (gender: BotGender) => void;
  canStart: boolean;
  isLiveActive: boolean;
  fullViewVisible: boolean;
  setFullViewVisible: (visible: boolean) => void;
  startVoice: () => void;
  stopVoice: () => void;
  pauseVoice: () => void;
  resumeVoice: () => void;
  dismissPaused: () => void;
  registerReviewHandler: (handler: ((command: string) => void) | null) => void;
  reviewDraft: (command: string) => void;
  pendingReview: string | null;
  consumePendingReview: () => string | null;
  openFullVoice: () => void;
  registerOpenVoiceHandler: (handler: (() => void) | null) => void;
};

const LiveVoiceContext = createContext<LiveVoiceContextValue | null>(null);

export function LiveVoiceProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [consent, setConsent] = useState(false);
  const [captions, setCaptions] = useState<VoiceCaption[]>([]);
  const [draft, setDraft] = useState<string | null>(null);
  const [usage, setUsage] = useState<number | null>(null);
  const [thinking, setThinking] = useState(false);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [activeMedia, setActiveMedia] = useState<ActiveMedia | null>(null);
  const [fullViewVisible, setFullViewVisible] = useState(false);
  const [pendingReview, setPendingReview] = useState<string | null>(null);
  const [avatarGender, setAvatarGender] = useState<BotGender>("neutral");

  const reviewHandlerRef = useRef<((command: string) => void) | null>(null);
  const openVoiceHandlerRef = useRef<(() => void) | null>(null);
  const pausedRef = useRef(false);

  useEffect(() => {
    function onTts(event: Event) {
      const detail = (event as CustomEvent<{ speaking?: boolean }>).detail;
      const speaking = Boolean(detail?.speaking);
      setTtsSpeaking(speaking);
      if (speaking) {
        pausedRef.current = false;
        setPaused(false);
      }
    }
    window.addEventListener("buddyx:tts", onTts);
    return () => window.removeEventListener("buddyx:tts", onTts);
  }, []);

  const onEvent = useCallback(
    (event: LiveEvent) => {
      if (event.type === "gateway.session.created") setUsage(0);
      if (
        (event.type === "session.usage.updated" || event.type === "session.closed") &&
        typeof event.usage?.seconds === "number"
      ) {
        setUsage(voiceUsage(event.usage.seconds));
      }
      if (event.type === "app.delegation.pending") {
        setDraft(null);
        setThinking(true);
      }
      if (event.type === "app.action") {
        const action = event["action"] as BuddyAction | undefined;
        if (action?.kind === "reminder") {
          void queryClient.invalidateQueries({ queryKey: ["reminders"] });
          toast.success(
            `Alarm set: ${action.title} · ${new Date(action.due_at).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })}`,
          );
        } else if (action?.kind === "memory") {
          void queryClient.invalidateQueries({ queryKey: ["memories"] });
          void queryClient.invalidateQueries({ queryKey: ["workspace"] });
          toast.success(`Learned & saved: ${action.content}`);
        } else if (action?.kind === "deleted") {
          void queryClient.invalidateQueries();
          toast.success(`Deleted: ${action.target}`);
        } else if (action?.kind === "media") {
          setActiveMedia({
            query: action.query,
            media: action.media,
            url: action.url ?? "",
          });
        }
      }
      if (event.type === "app.assistant.draft") {
        const plan = event["plan"];
        if (
          plan &&
          typeof plan === "object" &&
          "command" in plan &&
          typeof plan.command === "string"
        ) {
          setDraft(plan.command);
          setThinking(false);
        }
      }
      if (event.type === "session.output_transcript.delta") setThinking(false);
      if (event.type === "app.closed") setThinking(false);
      if (
        event.type === "session.input_transcript.delta" ||
        event.type === "session.output_transcript.delta"
      ) {
        if (typeof event["delta"] !== "string") return;
        const role = event.type === "session.input_transcript.delta" ? "user" : "assistant";
        const text = event["delta"];
        const start = typeof event["start_ms"] === "number" ? event["start_ms"] : 0;
        const end = typeof event["end_ms"] === "number" ? event["end_ms"] : start;
        setCaptions((previous) => {
          const rows = [...previous];
          let index = -1;
          for (let i = rows.length - 1; i >= 0; i--) {
            const candidate = rows[i];
            if (
              candidate &&
              candidate.role === role &&
              start <= candidate.end + 1200 &&
              end >= candidate.start
            ) {
              index = i;
              break;
            }
          }
          const row = index >= 0 ? rows[index] : undefined;
          if (row) {
            rows[index] = {
              ...row,
              text: row.text + text,
              end: Math.max(row.end, end),
              start: Math.min(row.start, start),
            };
          } else {
            rows.push({ role, text, start, end });
          }
          return rows.slice(-30);
        });
      }
    },
    [queryClient],
  );

  const voice = useLiveVoice({
    onEvent,
    startData: async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Please sign in again.");
      return {
        token: data.session.access_token,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
    },
  });

  const wakeRef = useRef<ReturnType<typeof useWakeWord> | null>(null);
  const startVoice = useCallback(() => {
    pausedRef.current = false;
    setPaused(false);
    wakeRef.current?.stop();
    setCaptions([]);
    setDraft(null);
    setUsage(null);
    voice.start();
  }, [voice]);

  const wake = useWakeWord(startVoice);
  wakeRef.current = wake;

  const stopVoice = useCallback(() => {
    pausedRef.current = false;
    setPaused(false);
    wake.stop();
    voice.stop();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setTtsSpeaking(false);
  }, [wake, voice]);

  const pauseVoice = useCallback(() => {
    pausedRef.current = true;
    setPaused(true);
    wake.stop();
    if (voice.status !== "idle" && voice.status !== "closed") {
      voice.stop();
    }
    if ("speechSynthesis" in window && window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
    }
    setTtsSpeaking(false);
  }, [wake, voice]);

  const resumeVoice = useCallback(() => {
    pausedRef.current = false;
    setPaused(false);
    if ("speechSynthesis" in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setTtsSpeaking(true);
      return;
    }
    setCaptions([]);
    setDraft(null);
    setUsage(null);
    voice.start();
  }, [voice]);

  const dismissPaused = useCallback(() => {
    pausedRef.current = false;
    setPaused(false);
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const registerReviewHandler = useCallback((handler: ((command: string) => void) | null) => {
    reviewHandlerRef.current = handler;
  }, []);

  const registerOpenVoiceHandler = useCallback((handler: (() => void) | null) => {
    openVoiceHandlerRef.current = handler;
  }, []);

  const reviewDraft = useCallback(
    (command: string) => {
      setDraft(null);
      if (reviewHandlerRef.current) {
        reviewHandlerRef.current(command);
        return;
      }
      setPendingReview(command);
      void navigate({ to: "/chat" });
    },
    [navigate],
  );

  const consumePendingReview = useCallback(() => {
    const value = pendingReview;
    if (value) setPendingReview(null);
    return value;
  }, [pendingReview]);

  const openFullVoice = useCallback(() => {
    if (openVoiceHandlerRef.current) {
      openVoiceHandlerRef.current();
      return;
    }
    void navigate({ to: "/chat" });
  }, [navigate]);

  const canStart = voice.status === "idle" || voice.status === "closed";
  const listening = wake.status === "listening";
  const isLiveActive =
    voice.status === "connecting" ||
    voice.status === "connected" ||
    voice.status === "stopping" ||
    listening ||
    wake.status === "starting" ||
    ttsSpeaking;

  const avatarState: BuddyAvatarState =
    voice.speaking || ttsSpeaking
      ? "speaking"
      : thinking
        ? "thinking"
        : voice.status === "connected" || listening
          ? "listening"
          : "ready";

  const value = useMemo<LiveVoiceContextValue>(
    () => ({
      voice,
      wake,
      captions,
      draft,
      setDraft,
      usage,
      thinking,
      ttsSpeaking,
      paused,
      activeMedia,
      setActiveMedia,
      consent,
      setConsent,
      avatarState,
      avatarGender,
      setAvatarGender,
      canStart,
      isLiveActive,
      fullViewVisible,
      setFullViewVisible,
      startVoice,
      stopVoice,
      pauseVoice,
      resumeVoice,
      dismissPaused,
      registerReviewHandler,
      reviewDraft,
      pendingReview,
      consumePendingReview,
      openFullVoice,
      registerOpenVoiceHandler,
    }),
    [
      voice,
      wake,
      captions,
      draft,
      usage,
      thinking,
      ttsSpeaking,
      paused,
      activeMedia,
      consent,
      avatarState,
      avatarGender,
      canStart,
      isLiveActive,
      fullViewVisible,
      startVoice,
      stopVoice,
      pauseVoice,
      resumeVoice,
      dismissPaused,
      registerReviewHandler,
      reviewDraft,
      pendingReview,
      consumePendingReview,
      openFullVoice,
      registerOpenVoiceHandler,
    ],
  );

  return <LiveVoiceContext.Provider value={value}>{children}</LiveVoiceContext.Provider>;
}

export function useBuddyVoice(): LiveVoiceContextValue {
  const ctx = useContext(LiveVoiceContext);
  if (!ctx) {
    throw new Error("useBuddyVoice must be used inside LiveVoiceProvider");
  }
  return ctx;
}
