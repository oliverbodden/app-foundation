"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { makeSupabase } from "@app/shared";

let client: SupabaseClient | null | undefined;

/** One browser-wide Supabase client (null when env vars aren't set). */
export function getSupabase(): SupabaseClient | null {
  if (client === undefined) {
    client = makeSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  }
  return client;
}

/**
 * Make sure there's a signed-in user. Until real accounts exist, visitors get a
 * guest (anonymous) account that stays signed in on this browser.
 */
export async function ensureSession(db: SupabaseClient): Promise<{ userId: string; isGuest: boolean }> {
  const { data } = await db.auth.getSession();
  if (data.session) {
    return { userId: data.session.user.id, isGuest: data.session.user.is_anonymous ?? true };
  }
  const { data: signedIn, error } = await db.auth.signInAnonymously();
  if (error || !signedIn.user) {
    const msg = error?.message ?? "Unknown error";
    if (/anonymous/i.test(msg)) {
      throw new Error("Saving is off: guest sign-in isn't enabled in Supabase yet (Authentication → Sign In / Providers → Allow anonymous sign-ins).");
    }
    throw new Error(`Couldn't start a session: ${msg}`);
  }
  return { userId: signedIn.user.id, isGuest: true };
}
