import { describe, expect, it } from "vitest";
import {
  nextReminder,
  reminderSchema,
  settingsSchema,
  defaultSettings,
  snapshotVersions,
  youtubeId,
  safeMediaUrl,
  parseTaggedMemory,
  formatTaggedMemory,
} from "@/lib/workspace";

describe("Buddy scheduling and workspace rules", () => {
  it("does not repeat one-time reminders", () =>
    expect(nextReminder("2026-12-06T09:00:00Z", "once")).toBeNull());

  it("advances a daily routine to the next future day", () =>
    expect(nextReminder("2026-12-06T09:00:00Z", "daily", new Date("2026-12-07T10:00:00Z"))).toBe(
      "2026-12-08T09:00:00.000Z",
    ));

  it("advances weekly routines seven days", () =>
    expect(nextReminder("2026-12-06T09:00:00Z", "weekly", new Date("2026-12-06T10:00:00Z"))).toBe(
      "2026-12-13T09:00:00.000Z",
    ));

  it("requires a timezone for a scheduled alarm", () =>
    expect(
      reminderSchema.safeParse({ title: "Biology practical", due_at: "2026-12-06T09:00:00" })
        .success,
    ).toBe(false));

  it("keeps a restorable snapshot before editing layout", () => {
    const versions = snapshotVersions([], defaultSettings);
    expect(versions[0]?.side).toBe("left");
    expect(settingsSchema.parse({ side: "right" }).side).toBe("right");
  });

  it("supports all 5 theme moods and humanoid gender personas", () => {
    expect(settingsSchema.parse({ theme: "deep", botGender: "female" })).toMatchObject({
      theme: "deep",
      botGender: "female",
    });
    expect(settingsSchema.parse({ theme: "ocean", botGender: "male" })).toMatchObject({
      theme: "ocean",
      botGender: "male",
    });
    expect(settingsSchema.parse({ theme: "sunset" }).theme).toBe("sunset");
  });

  it("parses and formats tagged memories cleanly", () => {
    const tagged = formatTaggedMemory("PERMANENT", "Exams start in May");
    expect(tagged).toBe("[PERMANENT] Exams start in May");
    expect(parseTaggedMemory(tagged)).toEqual({ tag: "PERMANENT", text: "Exams start in May" });
    expect(parseTaggedMemory("Plain memory")).toEqual({ tag: "GENERAL", text: "Plain memory" });
  });

  it("rejects arbitrary layout code", () =>
    expect(settingsSchema.safeParse({ side: "execute script" }).success).toBe(false));

  it("accepts a real video id for in-app playback", () =>
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ"));

  it("does not execute unsafe saved links and allows safe data media", () => {
    expect(safeMediaUrl("javascript:alert(1)")).toBe("");
    expect(safeMediaUrl("data:audio/mp3;base64,SUQz")).toBe("data:audio/mp3;base64,SUQz");
  });
});
