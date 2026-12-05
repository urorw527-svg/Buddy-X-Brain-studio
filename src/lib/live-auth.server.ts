import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { defaultSettings, settingsSchema, type BotGender } from "./workspace";

export type VoiceSessionAuth = {
  contextJson: string;
  db: SupabaseClient<Database>;
  userId: string;
  botGender: BotGender;
};

export async function authorizeVoiceSession(token: string): Promise<VoiceSessionAuth> {
  const rawUrl =
    process.env["SUPABASE_URL"] ||
    process.env["VITE_SUPABASE_URL"] ||
    import.meta.env["VITE_SUPABASE_URL"];
  const rawKey =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  const url =
    rawUrl && !rawUrl.includes("lovable.cloud")
      ? rawUrl
      : "https://vgewvsifmenzgjklilib.supabase.co";
  const key =
    rawUrl && !rawUrl.includes("lovable.cloud") && rawKey
      ? rawKey
      : "sb_publishable_xzErg1NIVsxZInwJxz6xoQ_9QgZ-j60";
  if (!url || !key) throw new Error("Voice account access is unavailable.");
  const db = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        if (headers.get("Authorization") === `Bearer ${key}` && key.startsWith("sb_")) {
          headers.delete("Authorization");
        }
        return fetch(input, { ...init, headers });
      },
    },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new Error("Please sign in again before starting voice.");
  const [profile, memories, reminders, tasks, ws, recentMsgs] = await Promise.all([
    db.from("profiles").select("name,nickname").eq("id", data.user.id).maybeSingle(),
    db.from("memories").select("id,content").order("created_at", { ascending: false }).limit(50),
    db
      .from("reminders")
      .select("id,title,due_at,recurrence")
      .eq("done", false)
      .order("due_at")
      .limit(25),
    db.from("planner_tasks").select("title,day,done").order("day", { ascending: false }).limit(30),
    db.from("workspace_settings").select("settings").eq("user_id", data.user.id).maybeSingle(),
    db
      .from("messages")
      .select("role,content,created_at")
      .order("created_at", { ascending: false })
      .limit(18),
  ]);
  for (const result of [profile, memories, reminders, tasks, ws, recentMsgs]) {
    if (result.error) throw new Error("Could not read your assistant context.");
  }
  const settings = settingsSchema.parse(ws.data?.settings ?? defaultSettings);
  const contextJson = JSON.stringify({
    name: profile.data?.nickname || profile.data?.name || "friend",
    fullName: profile.data?.name || "friend",
    userInfo: settings.userInfo,
    aiCalibration: settings.aiCalibration,
    memories: memories.data,
    reminders: reminders.data,
    tasks: tasks.data,
    recentChats: (recentMsgs.data ?? []).map((m) => ({
      role: m.role,
      text: m.content.replace(/\n<!--actions:.*-->$/s, "").slice(0, 220),
    })),
  });
  return { contextJson, db, userId: data.user.id, botGender: settings.botGender };
}

export async function authorizeVoice(token: string) {
  const session = await authorizeVoiceSession(token);
  return session.contextJson;
}
