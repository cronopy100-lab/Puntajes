"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppUser } from "@/lib/auth-types";
import { LoginScreen } from "@/components/LoginScreen";
import { PuntajesApp } from "@/components/PuntajesApp";

type SeedInfo = {
  adminConfigured: boolean;
  userConfigured: boolean;
  hasUsers: boolean;
};

export function AuthGate() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [seed, setSeed] = useState<SeedInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      const body = (await response.json()) as {
        user?: AppUser | null;
        seed?: SeedInfo;
        error?: string;
      };
      if (!response.ok) throw new Error(body.error || "No se pudo leer la sesión");
      setUser(body.user ?? null);
      setSeed(body.seed ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de sesión");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    setUser(null);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 text-sm text-[var(--muted)]">
        Cargando sesión…
      </div>
    );
  }

  if (error && !user) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-4">
        <p className="rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-2.5 text-sm text-red-100">
          {error}
        </p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded-lg bg-[var(--accent)] px-4 py-2 font-display uppercase tracking-wider text-[#1a1206]"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen seed={seed} onLoggedIn={setUser} />;
  }

  return <PuntajesApp user={user} onLogout={() => void logout()} />;
}
