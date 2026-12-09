// App-wide state: the Supabase client, the signed-in parent, their family,
// and the "Right now we have…" choices shared by Today and Ideas.
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState, Platform } from "react-native";
import {
  DEFAULT_FILTERS,
  loadMyFamily,
  makeSupabase,
  type Family,
  type Filters,
  type Kind,
  type Member,
} from "@app/shared";

type FamilyState = { family: Family; members: Member[]; me: Member } | null;

type AppCtx = {
  db: SupabaseClient | null;
  session: Session | null;
  ready: boolean; // session restored and family loaded (or none)
  family: Family | null;
  members: Member[];
  me: Member | null;
  familyError: string | null;
  reloadFamily: () => Promise<void>;
  // Bumped after a plan or stamp so screens refetch.
  version: number;
  bump: () => void;
  kind: Kind;
  setKind: (k: Kind) => void;
  filters: Filters;
  setFilters: (f: Filters) => void;
};

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const db = useMemo(
    () =>
      makeSupabase(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, {
        auth: {
          storage: AsyncStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      }),
    []
  );
  const [session, setSession] = useState<Session | null>(null);
  const [restored, setRestored] = useState(false);
  const [fam, setFam] = useState<FamilyState>(null);
  const [famLoaded, setFamLoaded] = useState(false);
  const [familyError, setFamilyError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [kind, setKind] = useState<Kind>("route");
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  useEffect(() => {
    if (!db) {
      setRestored(true);
      return;
    }
    db.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setRestored(true);
    });
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    // Refresh tokens only while the app is in the foreground (Supabase's React Native guidance).
    const sub =
      Platform.OS !== "web"
        ? AppState.addEventListener("change", (st) =>
            st === "active" ? db.auth.startAutoRefresh() : db.auth.stopAutoRefresh()
          )
        : null;
    return () => {
      data.subscription.unsubscribe();
      sub?.remove();
    };
  }, [db]);

  const userId = session?.user.id ?? null;

  const reloadFamily = useCallback(async () => {
    if (!db || !userId) {
      setFam(null);
      setFamLoaded(true);
      return;
    }
    try {
      setFamilyError(null);
      setFam(await loadMyFamily(db, userId));
    } catch (e) {
      setFamilyError((e as Error).message);
    } finally {
      setFamLoaded(true);
    }
  }, [db, userId]);

  useEffect(() => {
    setFamLoaded(false);
    reloadFamily();
  }, [reloadFamily]);

  const value: AppCtx = {
    db,
    session,
    ready: restored && (!userId || famLoaded),
    family: fam?.family ?? null,
    members: fam?.members ?? [],
    me: fam?.me ?? null,
    familyError,
    reloadFamily,
    version,
    bump: () => setVersion((v) => v + 1),
    kind,
    setKind,
    filters,
    setFilters,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

/** Same as useApp, for screens that only render once signed in with a family. */
export function useFamily() {
  const app = useApp();
  if (!app.db || !app.family || !app.me) throw new Error("No family loaded");
  return { ...app, db: app.db, family: app.family, me: app.me };
}

/** Loads data with the given function; reloads when deps or the app version change. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const { version } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const run = useCallback(() => {
    setLoading(true);
    return fn()
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch(setError)
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);
  useEffect(() => {
    run();
  }, [run]);
  return { data, error, loading, reload: run };
}
