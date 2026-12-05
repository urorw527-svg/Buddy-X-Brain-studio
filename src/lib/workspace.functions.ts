import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  aiCalibrationSchema,
  defaultSettings,
  safeMediaUrl,
  settingsSchema,
  snapshotVersions,
  userInfoSchema,
} from "./workspace";

const partialSettingsSchema = settingsSchema
  .omit({ userInfo: true, aiCalibration: true })
  .partial()
  .extend({
    userInfo: userInfoSchema.partial().optional(),
    aiCalibration: aiCalibrationSchema.partial().optional(),
  });

export const changeWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) =>
    z
      .object({ settings: partialSettingsSchema.optional(), undo: z.boolean().default(false) })
      .parse(value),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: row, error: readError } = await db
      .from("workspace_settings")
      .select("*")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (readError) throw readError;
    const current = settingsSchema.parse(row?.settings ?? defaultSettings);
    const parsed = z.array(settingsSchema).safeParse(row?.versions ?? []);
    const versions = parsed.success ? parsed.data : [];
    let settings = current;
    let history = versions;
    if (data.undo) {
      const last = versions.at(-1);
      if (last) {
        settings = last;
        history = versions.slice(0, -1);
      }
    } else {
      const patch = data.settings ?? {};
      settings = settingsSchema.parse({
        ...current,
        ...patch,
        userInfo: { ...current.userInfo, ...(patch.userInfo ?? {}) },
        aiCalibration: { ...current.aiCalibration, ...(patch.aiCalibration ?? {}) },
      });
      history = snapshotVersions(versions, current);
    }
    const { error } = await db
      .from("workspace_settings")
      .upsert({ user_id: context.userId, settings, versions: history });
    if (error) throw error;
    return settings;
  });

export const saveLibraryItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) =>
    z
      .object({
        title: z.string().min(1).max(300),
        folder: z.string().trim().min(1).max(100),
        kind: z.enum(["note", "video", "music", "link"]),
        content: z.string().max(100000).default(""),
        url: z
          .string()
          .max(1_500_000)
          .refine((s) => s === "" || Boolean(safeMediaUrl(s)), "Invalid media URL")
          .default(""),
      })
      .parse(value),
  )
  .handler(async ({ data, context }) => {
    const { data: folder, error: folderError } = await context.supabase
      .from("folders")
      .upsert({ user_id: context.userId, name: data.folder }, { onConflict: "user_id,name" })
      .select("id")
      .single();
    if (folderError) throw folderError;
    const { data: item, error } = await context.supabase
      .from("library_items")
      .insert({
        user_id: context.userId,
        folder_id: folder.id,
        title: data.title,
        kind: data.kind,
        content: data.content,
        url: data.url,
      })
      .select()
      .single();
    if (error) throw error;
    return item;
  });
