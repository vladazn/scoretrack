"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api, setDemoUserId } from "@/lib/client";
import type { MeDto } from "@/lib/types";

type SessionResponse = {
  authMode: "demo" | "magic";
  googleSignIn?: boolean;
  me: MeDto | null;
};

type Identity = {
  me: MeDto | null;
  authMode: "demo" | "magic";
  /** Whether this deployment has Google credentials configured. */
  googleSignIn: boolean;
  /** False until the first /api/session round-trip finishes. */
  ready: boolean;
  refresh: () => Promise<MeDto | null>;
  /** Demo only: make this browser window act as someone else. */
  becomeUser: (userId: string) => Promise<void>;
  setMe: (me: MeDto) => void;
  signOut: () => Promise<void>;
};

const IdentityContext = createContext<Identity | null>(null);

export function IdentityProvider({ children }: { children: React.ReactNode }) {
  const [me, setMeState] = useState<MeDto | null>(null);
  const [authMode, setAuthMode] = useState<"demo" | "magic">("demo");
  const [googleSignIn, setGoogleSignIn] = useState(false);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await api<SessionResponse>("/api/session");
      setAuthMode(data.authMode);
      setGoogleSignIn(Boolean(data.googleSignIn));
      setMeState(data.me);
      return data.me;
    } catch {
      setMeState(null);
      return null;
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const becomeUser = useCallback(
    async (userId: string) => {
      setDemoUserId(userId);
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    setDemoUserId(null);
    await api("/api/auth/signout", { method: "POST" }).catch(() => undefined);
    setMeState(null);
  }, []);

  const value = useMemo<Identity>(
    () => ({ me, authMode, googleSignIn, ready, refresh, becomeUser, setMe: setMeState, signOut }),
    [me, authMode, googleSignIn, ready, refresh, becomeUser, signOut],
  );

  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>;
}

export function useIdentity(): Identity {
  const context = useContext(IdentityContext);
  if (!context) throw new Error("useIdentity must be used inside <IdentityProvider>.");
  return context;
}
