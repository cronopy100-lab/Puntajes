"use client";

import { useState, type FormEvent } from "react";
import type { AppUser } from "@/lib/auth-types";

type SeedInfo = {
  adminConfigured: boolean;
  userConfigured: boolean;
  hasUsers: boolean;
};

export function LoginScreen({
  seed,
  onLoggedIn,
}: {
  seed: SeedInfo | null;
  onLoggedIn: (user: AppUser) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const body = (await response.json()) as { user?: AppUser; error?: string };
      if (!response.ok || !body.user) {
        throw new Error(body.error || "No se pudo iniciar sesión");
      }
      onLoggedIn(body.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al iniciar sesión");
    } finally {
      setBusy(false);
    }
  }

  const missingSeed = seed && !seed.hasUsers;

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[var(--panel)]/90 backdrop-blur">
        <div className="mx-auto max-w-lg px-4 py-8 sm:px-6">
          <p className="font-display text-xs uppercase tracking-[0.28em] text-[var(--accent)]">
            CRONOPY Paraguay
          </p>
          <h1 className="font-display text-4xl uppercase tracking-wide text-[var(--ink)] sm:text-5xl">
            Puntajes
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted)] sm:text-base">
            Iniciá sesión para consultar el campeonato o administrarlo.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-8 sm:px-6">
        <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 sm:p-6">
          <h2 className="font-display text-2xl uppercase tracking-wide text-[var(--ink)]">
            Iniciar sesión
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Administrador: gestiona importación, fotos, logos y puntajes. Usuario: solo consulta,
            reportes y compartir.
          </p>

          {missingSeed && (
            <div className="mt-4 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3.5 py-2.5 text-sm text-[var(--ink)]">
              Todavía no hay usuarios. Configurá los secretos{" "}
              <span className="font-mono">AUTH_ADMIN_USERNAME</span>,{" "}
              <span className="font-mono">AUTH_ADMIN_PASSWORD</span>,{" "}
              <span className="font-mono">AUTH_USER_USERNAME</span> y{" "}
              <span className="font-mono">AUTH_USER_PASSWORD</span> en Cursor y republicá la app.
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-2.5 text-sm text-red-100">
              {error}
            </div>
          )}

          <form className="mt-5 space-y-4" onSubmit={submit}>
            <label className="block text-sm">
              <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                Usuario
              </span>
              <input
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-base text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                Contraseña
              </span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-base text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                required
              />
            </label>
            <button
              type="submit"
              disabled={busy || Boolean(missingSeed)}
              className="w-full rounded-lg bg-[var(--accent)] px-5 py-2.5 font-display text-base uppercase tracking-wider text-[#1a1206] hover:bg-[var(--accent-2)] disabled:opacity-40"
            >
              {busy ? "Entrando…" : "Entrar"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
