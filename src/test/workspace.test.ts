import { describe, expect, it } from 'vitest';
import { nextReminder, reminderSchema, settingsSchema, defaultSettings, snapshotVersions, youtubeId, safeMediaUrl } from '@/lib/workspace';
describe('Buddy scheduling and workspace rules', () => {
  it('does not repeat one-time reminders', () => expect(nextReminder('2026-12-06T09:00:00Z', 'once')).toBeNull());
  it('advances a daily routine to the next future day', () => expect(nextReminder('2026-12-06T09:00:00Z', 'daily', new Date('2026-12-07T10:00:00Z'))).toBe('2026-12-08T09:00:00.000Z'));
  it('advances weekly routines seven days', () => expect(nextReminder('2026-12-06T09:00:00Z', 'weekly', new Date('2026-12-06T10:00:00Z'))).toBe('2026-12-13T09:00:00.000Z'));
  it('requires a timezone for a scheduled alarm', () => expect(reminderSchema.safeParse({ title: 'Biology practical', due_at: '2026-12-06T09:00:00' }).success).toBe(false));
  it('keeps a restorable snapshot before editing layout', () => { const versions = snapshotVersions([], defaultSettings); expect(versions[0]?.side).toBe('left'); expect(settingsSchema.parse({ side: 'right' }).side).toBe('right'); });
  it('rejects arbitrary layout code', () => expect(settingsSchema.safeParse({ side: 'execute script' }).success).toBe(false));
  it('accepts a real video id for in-app playback', () => expect(youtubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ'));
  it('does not execute unsafe saved links', () => expect(safeMediaUrl('javascript:alert(1)')).toBe(''));
});
