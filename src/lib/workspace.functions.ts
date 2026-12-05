import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { defaultSettings, settingsSchema, snapshotVersions } from './workspace';

export const changeWorkspace = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({ settings: settingsSchema.partial().optional(), undo: z.boolean().default(false) }).parse(value))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: row, error: readError } = await db.from('workspace_settings').select('*').eq('user_id', context.userId).maybeSingle();
    if (readError) throw readError;
    const current = settingsSchema.parse(row?.settings ?? defaultSettings);
    const parsed = z.array(settingsSchema).safeParse(row?.versions ?? []);
    const versions = parsed.success ? parsed.data : [];
    let settings = current;
    let history = versions;
    if (data.undo) {
      const last = versions.at(-1);
      if (last) { settings = last; history = versions.slice(0, -1); }
    } else { settings = settingsSchema.parse({ ...current, ...data.settings }); history = snapshotVersions(versions, current); }
    const { error } = await db.from('workspace_settings').upsert({ user_id: context.userId, settings, versions: history });
    if (error) throw error;
    return settings;
  });

export const saveLibraryItem = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({ title: z.string().min(1).max(300), folder: z.string().trim().min(1).max(100), kind: z.enum(['note', 'video', 'music', 'link']), content: z.string().max(50000).default(''), url: z.union([z.literal(''), z.url().refine((s) => /^https?:\/\//.test(s))]).default('') }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: folder, error: folderError } = await context.supabase.from('folders').upsert({ user_id: context.userId, name: data.folder }, { onConflict: 'user_id,name' }).select('id').single();
    if (folderError) throw folderError;
    const { data: item, error } = await context.supabase.from('library_items').insert({ user_id: context.userId, folder_id: folder.id, title: data.title, kind: data.kind, content: data.content, url: data.url }).select().single();
    if (error) throw error;
    return item;
  });
