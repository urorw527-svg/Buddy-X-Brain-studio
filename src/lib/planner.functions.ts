import { createServerFn } from "@tanstack/react-start";
import { ThinkingLevel, Type } from "@google/genai";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getGeminiClient, isRateLimitError, withGeminiRetry } from "./gemini.server";
import { defaultSettings, settingsSchema } from "./workspace";

const planResponseSchema = z.object({
  summary: z.string().optional().default("Schedule assembled for your day."),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(240),
        timeLabel: z.string().max(40).optional().default(""),
        dueAtIso: z.string().optional().default(""),
      }),
    )
    .min(1)
    .max(20),
});

export const assembleDaySchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) =>
    z
      .object({
        works: z.string().min(1).max(3000),
        day: z.iso.date(),
        tz: z.string().max(80),
        createReminders: z.boolean().default(true),
      })
      .parse(value),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: wsRow } = await db
      .from("workspace_settings")
      .select("settings")
      .eq("user_id", context.userId)
      .maybeSingle();
    const settings = settingsSchema.parse(wsRow?.settings ?? defaultSettings);
    const lead = settings.aiCalibration.alarmLeadMinutes;

    const ai = getGeminiClient();
    const prompt = `Organize the user's tasks/works below into a realistic, motivating ordered schedule for ${data.day} in timezone ${data.tz}.
Current time: ${new Date().toISOString()}.
User context: class=${settings.userInfo.className || "general"}, school=${settings.userInfo.school || ""}, goals=${settings.userInfo.goals || ""}.
Alarm calibration lead minutes: ${lead} (shift reminder ISO times ${lead} minutes earlier if > 0).
Return JSON matching the schema. Each item's title should be clear and include the suggested time window (e.g. "04:00 PM - 05:00 PM · Math revision"). Set dueAtIso as a valid ISO 8601 string with timezone offset for ${data.day} when a reminder makes sense (future time only if ${data.day} is today).
User's works:
${data.works}`;

    const schema = {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              timeLabel: { type: Type.STRING },
              dueAtIso: { type: Type.STRING },
            },
            required: ["title", "timeLabel", "dueAtIso"],
          },
        },
      },
      required: ["summary", "items"],
    };

    const runModel = async (model: string, useThinking: boolean) =>
      withGeminiRetry(
        () =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: schema,
              ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } } : {}),
            },
          }),
        { maxRetries: 1, baseDelayMs: 700 },
      );

    let response;
    try {
      response = await runModel("gemini-4-neon", true);
    } catch {
      try {
        response = await runModel("gemini-4-hydrogen", true);
      } catch (err) {
        if (isRateLimitError(err)) {
          response = await runModel("gemini-3.1-flash-lite", false);
        } else {
          throw err;
        }
      }
    }

    const parsed = planResponseSchema.parse(JSON.parse((response.text ?? "{}").trim()));
    const { data: insertedTasks, error: taskErr } = await db
      .from("planner_tasks")
      .insert(
        parsed.items.map((item) => ({
          title: item.title,
          day: data.day,
          user_id: context.userId,
        })),
      )
      .select("id,title,day,done");
    if (taskErr) throw taskErr;

    let createdReminders = 0;
    if (data.createReminders) {
      const nowMs = Date.now();
      for (const item of parsed.items) {
        if (!item.dueAtIso) continue;
        const ts = new Date(item.dueAtIso).getTime();
        if (!Number.isFinite(ts) || ts <= nowMs) continue;
        const { error: remErr } = await db.from("reminders").insert({
          title: item.title,
          due_at: new Date(ts).toISOString(),
          recurrence: "once",
          user_id: context.userId,
        });
        if (!remErr) createdReminders++;
      }
    }

    return {
      summary: parsed.summary,
      tasks: insertedTasks ?? [],
      remindersCreated: createdReminders,
    };
  });
