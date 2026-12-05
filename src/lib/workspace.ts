import { z } from "zod";
import { addDays, addWeeks } from "date-fns";

export const themeMoodSchema = z.enum(["dark", "deep", "light", "ocean", "sunset"]);
export type ThemeMood = z.infer<typeof themeMoodSchema>;

export const botGenderSchema = z.enum(["neutral", "male", "female"]);
export type BotGender = z.infer<typeof botGenderSchema>;

export const userInfoSchema = z.object({
  className: z.string().max(100).default(""),
  school: z.string().max(150).default(""),
  goals: z.string().max(400).default(""),
  preferredLanguage: z.string().max(60).default(""),
  onboardingDone: z.boolean().default(false),
});
export type UserInfo = z.infer<typeof userInfoSchema>;

export const aiCalibrationSchema = z.object({
  alarmLeadMinutes: z.number().int().min(0).max(120).default(0),
  adviceNotes: z.array(z.string().max(300)).max(25).default([]),
  universalRules: z.array(z.string().max(300)).max(25).default([]),
});
export type AiCalibration = z.infer<typeof aiCalibrationSchema>;

export const settingsSchema = z.object({
  theme: themeMoodSchema.default("dark"),
  side: z.enum(["left", "right"]).default("left"),
  panel: z
    .enum(["topics", "reminders", "memories", "library", "planner", "study", "settings"])
    .default("topics"),
  compact: z.boolean().default(false),
  avatar: z.boolean().default(true),
  playerSize: z.enum(["normal", "large"]).default("normal"),
  botGender: botGenderSchema.default("neutral"),
  userInfo: userInfoSchema.default({
    className: "",
    school: "",
    goals: "",
    preferredLanguage: "",
    onboardingDone: false,
  }),
  aiCalibration: aiCalibrationSchema.default({
    alarmLeadMinutes: 0,
    adviceNotes: [],
    universalRules: [],
  }),
  shortcuts: z
    .array(z.object({ label: z.string().min(1).max(30), prompt: z.string().min(1).max(300) }))
    .max(8)
    .default([]),
});

export type WorkspaceSettings = z.infer<typeof settingsSchema>;
export const defaultSettings = settingsSchema.parse({});
export const recurrenceSchema = z.enum(["once", "daily", "weekly"]);
export const reminderSchema = z.object({
  title: z.string().min(1).max(300),
  due_at: z.iso.datetime({ offset: true }),
  recurrence: recurrenceSchema.default("once"),
});

export function nextReminder(due: string, recurrence: string, now = new Date()) {
  if (recurrence === "once") return null;
  const date = new Date(due);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid reminder date");
  let next = date;
  do {
    next = recurrence === "weekly" ? addWeeks(next, 1) : addDays(next, 1);
  } while (next <= now);
  return next.toISOString();
}

export function safeMediaUrl(value: string) {
  try {
    if (value.startsWith("data:")) {
      return /^data:(?:image|audio|video)\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(value)
        ? value
        : "";
    }
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

export function youtubeId(value: string) {
  const safe = safeMediaUrl(value);
  if (!safe || safe.startsWith("data:")) return null;
  const url = new URL(safe);
  const host = url.hostname.replace(/^www\./, "");
  const id =
    host === "youtu.be"
      ? url.pathname.slice(1)
      : ["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)
        ? (url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1])
        : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

export function snapshotVersions(versions: unknown, current: WorkspaceSettings) {
  const previous = z.array(settingsSchema).safeParse(versions);
  return [...(previous.success ? previous.data : []), current].slice(-20);
}

export type MemoryTag = "PERMANENT" | "ADVICE" | "CHAT_LEARNED" | "UNIVERSAL" | "GENERAL";

export function parseTaggedMemory(content: string): { tag: MemoryTag; text: string } {
  const match = content.match(/^\[(PERMANENT|ADVICE|CHAT_LEARNED|UNIVERSAL)\]\s*(.*)$/s);
  if (match && match[1]) {
    return { tag: match[1] as MemoryTag, text: match[2]?.trim() ?? "" };
  }
  return { tag: "GENERAL", text: content };
}

export function formatTaggedMemory(tag: MemoryTag, text: string): string {
  const clean = text.replace(/^\[(PERMANENT|ADVICE|CHAT_LEARNED|UNIVERSAL)\]\s*/i, "").trim();
  if (tag === "GENERAL") return clean;
  return `[${tag}] ${clean}`;
}

export type BuddyAction =
  | { kind: "reminder"; title: string; due_at: string; recurrence?: string }
  | { kind: "memory"; content: string; tag?: MemoryTag }
  | { kind: "media"; query: string; media: "video" | "music"; url?: string }
  | { kind: "file"; filename: string; content: string }
  | { kind: "workspace"; message: string }
  | { kind: "library"; title: string; folder: string }
  | { kind: "planner"; title: string }
  | { kind: "study"; subject: string }
  | { kind: "deleted"; target: string };
