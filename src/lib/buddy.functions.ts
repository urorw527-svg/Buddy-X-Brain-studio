import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { runBuddy, friendlyError } from "./buddy.server";

export const sendToBuddy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().min(1).max(4000), tz: z.string().max(80), topicId: z.string().uuid().nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    try {
      return { ok: true as const, ...(await runBuddy(context.supabase, context.userId, data.text, data.tz, data.topicId)) };
    } catch (e) {
      return { ok: false as const, error: friendlyError(e) };
    }
  });
