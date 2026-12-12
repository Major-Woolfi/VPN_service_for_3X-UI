"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { SanitizedUser } from "@/lib/types";
import { SESSION_HOST_EVENT, clearStoredUser, getMe, logoutUser, writeStoredUser } from "@/lib/api";
import { syncLangFromDb } from "@/lib/i18n";

interface AuthContextType {
  user: SanitizedUser | null;
  setUser: React.Dispatch<React.SetStateAction<SanitizedUser | null>>;
  loading: boolean;
  logout: () => Promise<void>;
  refreshUser: (signal?: AbortSignal) => Promise<SanitizedUser | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({
  children,
  initialUser = null,
  mayHaveSession = false,
}: {
  children: ReactNode;
  initialUser?: SanitizedUser | null;
  mayHaveSession?: boolean;
}) {
  const router = useRouter();
  const [user, setUser] = useState<SanitizedUser | null>(initialUser);
  const [refreshing, setRefreshing] = useState(false);
  const [initializing, setInitializing] = useState(mayHaveSession && !initialUser);
  const sessionLostRef = useRef(false);
  const generationRef = useRef(0);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const pendingRefreshRef = useRef(0);

  useEffect(() => {
    const handleSessionLost = () => {
      if (sessionLostRef.current) return;
      sessionLostRef.current = true;
      generationRef.current += 1;
      refreshAbortRef.current?.abort();
      clearStoredUser();
      setUser(null);
      router.replace("/login?reason=session_expired");
    };
    window.addEventListener(SESSION_HOST_EVENT, handleSessionLost);
    return () => window.removeEventListener(SESSION_HOST_EVENT, handleSessionLost);
  }, [router]);

  const applyUser = useCallback((userData: SanitizedUser) => {
    setUser(userData);
    writeStoredUser(userData);
    if (userData.language) {
      syncLangFromDb(userData.language);
    }
    return userData;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    generationRef.current += 1;
    refreshAbortRef.current?.abort();

    try {
      await logoutUser();
    } catch (err) {
      // При сетевом сбое cookie может остаться живой. Инвалидируем её через
      // server-only роут, который чистит cookie независимо от ответа бота.
      const invalidateUrl = new URL("/api/session/expired", window.location.origin);
      invalidateUrl.searchParams.set(
        "next",
        `${window.location.pathname}${window.location.search}`,
      );
      try {
        const response = await fetch(invalidateUrl.toString(), {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok && !response.redirected) {
          // Сессия не инвалидирована: выходим с исходной ошибкой logout.
          throw err;
        }
      } catch {
        // Оставляем клиентское состояние нетронутым: сессия ещё может быть жива.
        throw err;
      }
    }

    clearStoredUser();
    setUser(null);
    router.replace("/login");
  }, [router]);

  const refreshUser = useCallback(
    async (signal?: AbortSignal): Promise<SanitizedUser | null> => {
      // Каждый новый запуск делает предыдущий устаревшим: в состояние попадает
      // только последний ответ, даже если старый запрос вернулся позже.
      refreshAbortRef.current?.abort();
      const generation = ++generationRef.current;
      const controller = new AbortController();
      refreshAbortRef.current = controller;
      const abortFromCaller = (): void => controller.abort(signal?.reason);
      if (signal) {
        if (signal.aborted) abortFromCaller();
        else signal.addEventListener("abort", abortFromCaller, { once: true });
      }
      pendingRefreshRef.current += 1;
      setRefreshing(true);
      try {
        const userData = await getMe(controller.signal);
        if (
          controller.signal.aborted ||
          generation !== generationRef.current ||
          sessionLostRef.current
        ) {
          return null;
        }
        applyUser(userData);
        return userData;
      } catch (err) {
        if (controller.signal.aborted || generation !== generationRef.current) return null;
        throw err;
      } finally {
        signal?.removeEventListener("abort", abortFromCaller);
        if (refreshAbortRef.current === controller) refreshAbortRef.current = null;
        pendingRefreshRef.current -= 1;
        if (pendingRefreshRef.current === 0) setRefreshing(false);
      }
    },
    [applyUser],
  );

  useEffect(() => {
    if (!initializing) return;
    let cancelled = false;
    queueMicrotask(() => {
      refreshUser()
        .catch(() => null)
        .finally(() => {
          if (!cancelled) setInitializing(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [initializing, refreshUser]);

  const value = useMemo(
    () => ({ user, setUser, loading: refreshing || initializing, logout, refreshUser }),
    [user, refreshing, initializing, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
