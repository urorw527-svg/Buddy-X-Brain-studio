import { z } from 'zod';
import { addDays, addWeeks } from 'date-fns';

export const settingsSchema = z.object({
  theme: z.enum(['dark', 'light']).default('dark'),
  side: z.enum(['left', 'right']).default('left'),
  panel: z.enum(['topics', 'reminders', 'memories', 'library', 'planner', 'study', 'settings']).default('topics'),
  compact: z.boolean().default(false),
  avatar: z.boolean().default(true),
  playerSize: z.enum(['normal', 'large']).default('normal'),
  shortcuts: z.array(z.object({ label: z.string().min(1).max(30), prompt: z.string().min(1).max(300) })).max(8).default([]),
});
export type WorkspaceSettings = z.infer<typeof settingsSchema>;
export const defaultSettings = settingsSchema.parse({});
export const recurrenceSchema = z.enum(['once', 'daily', 'weekly']);
export const reminderSchema = z.object({ title: z.string().min(1).max(300), due_at: z.iso.datetime({ offset: true }), recurrence: recurrenceSchema.default('once') });
export function nextReminder(due: string, recurrence: string, now = new Date()) {
  if (recurrence === 'once') return null;
  let date = new Date(due);
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid reminder date');
  do { date = recurrence === 'weekly' ? addWeeks(date, 1) : addDays(date, 1); } while (date <= now);
  return date.toISOString();
}
export function safeMediaUrl(value: string) {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''; } catch { return ''; }
}
export function youtubeId(value: string) {
  const safe = safeMediaUrl(value);
  if (!safe) return null;
  const url = new URL(safe);
  const host = url.hostname.replace(/^www\./, '');
  const id = host === 'youtu.be' ? url.pathname.slice(1) : ['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host) ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
export function snapshotVersions(versions: unknown, current: WorkspaceSettings) {
  const previous = z.array(settingsSchema).safeParse(versions);
  return [...(previous.success ? previous.data : []), current].slice(-20);
}
export type BuddyAction =
  | { kind: 'reminder'; title: string; due_at: string; recurrence?: string }
  | { kind: 'memory'; content: string }
  | { kind: 'media'; query: string; media: 'video' | 'music'; url?: string }
  | { kind: 'file'; filename: string; content: string }
  | { kind: 'workspace'; message: string }
  | { kind: 'library'; title: string; folder: string }
  | { kind: 'planner'; title: string }
  | { kind: 'study'; subject: string };
