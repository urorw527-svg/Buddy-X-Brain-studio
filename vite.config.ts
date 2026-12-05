// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { liveVoiceDev } from "./live-vite-plugin";

// Override stale container Supabase env vars (e.g., *.lovable.cloud) with project .env / .env.local values
for (const file of [".env", ".env.local"]) {
  const fullPath = path.resolve(process.cwd(), file);
  if (!existsSync(fullPath)) continue;
  for (const line of readFileSync(fullPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (
      key === "VITE_SUPABASE_URL" ||
      key === "VITE_SUPABASE_PUBLISHABLE_KEY" ||
      key === "SUPABASE_URL" ||
      key === "SUPABASE_PUBLISHABLE_KEY"
    ) {
      if (!process.env[key] || process.env["VITE_SUPABASE_URL"]?.includes("lovable.cloud") || process.env["SUPABASE_URL"]?.includes("lovable.cloud")) {
        process.env[key] = val;
      }
    }
  }
}

export default defineConfig({
  vite: {
    plugins: [liveVoiceDev()],
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
    },
  },
  nitro: {
    preset: "node-middleware",
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
