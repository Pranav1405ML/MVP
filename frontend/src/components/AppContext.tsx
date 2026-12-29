"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  AUTH_UNAUTHORIZED_EVENT,
  api,
  getStoredToken,
  setStoredToken,
} from "@/lib/api";
import {
  LoginInput,
  RegisterInput,
  SystemStatus,
  UserProfile,
} from "@/lib/types";

interface AppContextValue {
  user: UserProfile | null;
  systemStatus: SystemStatus | null;
  loading: boolean;
  backendError: string | null;
  login: (payload: LoginInput) => Promise<UserProfile>;
  register: (payload: RegisterInput) => Promise<UserProfile>;
  logout: () => void;
  updateSettings: (
    patch: Partial<
      Pick<
        UserProfile,
        | "name"
        | "city"
        | "preferred_language"
        | "senior_mode"
        | "high_contrast"
        | "voice_assisted_cues"
        | "auto_play_translated_tts"
        | "show_festival_reminders"
        | "email_notifications"
      >
    >
  ) => Promise<UserProfile | null>;
}

const AppContext = createContext<AppContextValue>({
  user: null,
  systemStatus: null,
  loading: true,
  backendError: null,
  login: async () => {
    throw new Error("Not ready");
  },
  register: async () => {
    throw new Error("Not ready");
  },
  logout: () => {},
  updateSettings: async () => null,
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const token = getStoredToken();

    Promise.all([
      api.getSystemStatus(),
      token ? api.getMe().catch(() => null) : Promise.resolve(null),
    ])
      .then(([status, me]) => {
        if (cancelled) return;
        setSystemStatus(status);
        if (token && !me) {
          setStoredToken(null);
        }
        setUser(me);
        setBackendError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setBackendError(
          err instanceof Error
            ? err.message
            : "Backend unavailable on port 8000"
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleUnauthorized = () => {
      setStoredToken(null);
      setUser(null);
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const senior = Boolean(user?.senior_mode);
    const highContrast = Boolean(user?.high_contrast || senior);
    root.dataset.senior = senior ? "true" : "false";
    root.dataset.highContrast = highContrast ? "true" : "false";
  }, [user?.senior_mode, user?.high_contrast]);

  const login = useCallback(async (payload: LoginInput) => {
    const res = await api.login(payload);
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (payload: RegisterInput) => {
    const res = await api.register(payload);
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  const updateSettings = useCallback(
    async (
      patch: Partial<
        Pick<
          UserProfile,
          | "name"
          | "city"
          | "preferred_language"
          | "senior_mode"
          | "high_contrast"
          | "voice_assisted_cues"
          | "auto_play_translated_tts"
          | "show_festival_reminders"
          | "email_notifications"
        >
      >
    ) => {
      if (!user) return null;
      const optimistic = { ...user, ...patch };
      setUser(optimistic);
      try {
        const saved = await api.updateSettings(patch);
        setUser(saved);
        return saved;
      } catch {
        return null;
      }
    },
    [user]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        systemStatus,
        loading,
        backendError,
        login,
        register,
        logout,
        updateSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
