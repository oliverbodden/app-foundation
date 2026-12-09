// Builds the phone app (apps/mobile) for the browser and puts it at /app in this site,
// so every Vercel preview has a link you can open on a phone: <preview-url>/app
// It reuses this site's Supabase settings (NEXT_PUBLIC_*), so previews point at the dev database.
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const mobile = resolve(web, "../mobile");
const out = resolve(web, "public/app");

rmSync(out, { recursive: true, force: true });
execSync(`npx --no-install expo export --platform web --output-dir "${out}"`, {
  cwd: mobile,
  stdio: "inherit",
  env: {
    ...process.env,
    EXPO_BASE_URL: "/app",
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    EXPO_PUBLIC_SUPABASE_ANON_KEY:
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  },
});
