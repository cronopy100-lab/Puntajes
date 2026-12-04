"use client";

import type { AppUser } from "@/lib/auth-types";

export function SessionBar({
  user,
  onLogout,
}: {
  user: AppUser;
  onLogout: () => void;
}) {
  const roleLabel = user.role === "admin" ? "Administrador" : "Usuario (solo consulta)";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
      <span>
        <span className="text-[var(--ink)]">{user.username}</span>
        {" · "}
        {roleLabel}
      </span>
      <button
        type="button"
        onClick={onLogout}
        className="rounded-lg border border-[var(--line)] px-3 py-1.5 text-[var(--ink)] hover:border-[var(--accent)]"
      >
        Cerrar sesión
      </button>
    </div>
  );
}
