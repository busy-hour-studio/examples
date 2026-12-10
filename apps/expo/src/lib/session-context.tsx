import {
  createUserClient,
  DEFAULT_BASE_URL,
  type Session,
  type UserClient,
} from "@examples/api";
import * as SecureStore from "expo-secure-store";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createDemoSession } from "./backend";

const SESSION_STORAGE_KEY = "busyhour.example.session";

interface SessionContextValue {
  session: Session | null;
  client: UserClient | null;
  apiBaseUrl: string;
  ready: boolean;
  signIn: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  const apiBaseUrl =
    process.env.EXPO_PUBLIC_BUSYHOUR_API_URL ?? DEFAULT_BASE_URL;

  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(SESSION_STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Session;
        if (parsed.token) {
          setSession(parsed);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (name: string) => {
    const next = await createDemoSession(name);
    await SecureStore.setItemAsync(SESSION_STORAGE_KEY, JSON.stringify(next));
    setSession(next);
  }, []);

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
    setSession(null);
  }, []);

  const client = useMemo(
    () =>
      session
        ? createUserClient({ token: session.token, baseUrl: apiBaseUrl })
        : null,
    [session, apiBaseUrl]
  );

  const value = useMemo<SessionContextValue>(
    () => ({ session, client, apiBaseUrl, ready, signIn, signOut }),
    [session, client, apiBaseUrl, ready, signIn, signOut]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used inside SessionProvider");
  }
  return ctx;
}
