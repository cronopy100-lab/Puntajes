"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  MODALITIES,
  displayBlockTitle,
  type Modality,
  type ModalityBlock,
} from "@/lib/modality-constants";
import { DEFAULT_EVENT_URL } from "@/lib/event-id";
import type { AppUser } from "@/lib/auth-types";
import { SessionBar } from "@/components/SessionBar";

export function ModalityHub({
  onOpen,
  user,
  onLogout,
}: {
  onOpen: (block: ModalityBlock) => void;
  user: AppUser;
  onLogout: () => void;
}) {
  const isAdmin = user.role === "admin";
  const [blocks, setBlocks] = useState<ModalityBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modality, setModality] = useState<Modality>("VELOCROSS");
  const [eventRef, setEventRef] = useState(DEFAULT_EVENT_URL);
  const [label, setLabel] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/blocks", { cache: "no-store" });
      const body = (await response.json()) as { blocks?: ModalityBlock[]; error?: string };
      if (!response.ok) throw new Error(body.error || "No se pudieron cargar los bloques");
      setBlocks(body.blocks ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar bloques");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const grouped = useMemo(() => {
    const map = new Map<Modality, ModalityBlock[]>();
    for (const modalityName of MODALITIES) map.set(modalityName, []);
    for (const block of blocks) {
      const list = map.get(block.modality) ?? [];
      list.push(block);
      map.set(block.modality, list);
    }
    return map;
  }, [blocks]);

  async function createBlock(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/blocks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          modality,
          eventRef,
          label: label.trim() || null,
        }),
      });
      const body = (await response.json()) as { block?: ModalityBlock; error?: string };
      if (!response.ok || !body.block) throw new Error(body.error || "No se pudo crear el bloque");
      setLabel("");
      await load();
      onOpen(body.block);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al crear el bloque");
    } finally {
      setSaving(false);
    }
  }

  async function removeBlock(block: ModalityBlock) {
    const ok = window.confirm(
      `¿Borrar el bloque «${displayBlockTitle(block)}»? Los puntajes del evento no se borran de Race Result.`,
    );
    if (!ok) return;
    setError(null);
    try {
      const response = await fetch(`/api/blocks/${block.id}`, { method: "DELETE" });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "No se pudo borrar");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al borrar");
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[var(--panel)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:px-6 lg:max-w-[1400px] lg:gap-5 lg:px-8 lg:py-7">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="font-display text-xs uppercase tracking-[0.28em] text-[var(--accent)] lg:text-sm">
                CRONOPY Paraguay
              </p>
              <h1 className="font-display text-3xl uppercase tracking-wide text-[var(--ink)] sm:text-4xl lg:text-5xl xl:text-6xl">
                Puntajes
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)] lg:text-lg">
                {isAdmin
                  ? "Organizá campeonatos por modalidad. Cada bloque junta varias fechas de Race Result (solo lectura) y acumula los puntajes por piloto y categoría."
                  : "Consultá campeonatos por modalidad: standings, reportes y gráficos. Sin edición."}
              </p>
            </div>
            <SessionBar user={user} onLogout={onLogout} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:max-w-[1400px] lg:px-8 lg:py-10">
        {error && (
          <div className="mb-4 rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-2.5 text-sm text-red-100 lg:text-base">
            {error}
          </div>
        )}

        {isAdmin && (
        <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 lg:p-6">
          <h2 className="font-display text-2xl uppercase tracking-wide text-[var(--ink)] lg:text-3xl">
            Nuevo bloque
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)] lg:text-base">
            Elegí la modalidad y pegá la primera fecha de my.raceresult.com. Después podés sumar más
            fechas dentro del bloque.
          </p>

          <form className="mt-5 grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto] lg:items-end" onSubmit={createBlock}>
            <label className="block text-sm lg:text-base">
              <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                Modalidad
              </span>
              <select
                value={modality}
                onChange={(event) => setModality(event.target.value as Modality)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
              >
                {MODALITIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm lg:text-base">
              <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                Evento Race Result
              </span>
              <input
                value={eventRef}
                onChange={(event) => setEventRef(event.target.value)}
                placeholder="https://my.raceresult.com/438079/ o 438079"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 font-mono text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
              />
            </label>

            <label className="block text-sm lg:text-base">
              <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                Nombre (opcional)
              </span>
              <input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder="ej. Nacional 2026"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--accent)] px-5 py-2.5 font-display text-sm uppercase tracking-wider text-[#1a1206] hover:bg-[var(--accent-2)] disabled:opacity-40 lg:text-base"
            >
              {saving ? "Creando…" : "Crear bloque"}
            </button>
          </form>
        </section>
        )}

        <section className={`${isAdmin ? "mt-8" : ""} space-y-6`}>
          <div>
            <h2 className="font-display text-2xl uppercase tracking-wide text-[var(--ink)] lg:text-3xl">
              Bloques por modalidad
            </h2>
            <p className="mt-1 text-sm text-[var(--muted)] lg:text-base">
              {isAdmin
                ? "Abrí un bloque para cargar fechas, asignar escala, guardar puntajes y ver el acumulado del campeonato."
                : "Abrí un bloque para ver standings, reportes y gráficos del campeonato."}
            </p>
          </div>

          {loading ? (
            <p className="text-sm text-[var(--muted)] lg:text-base">Cargando bloques…</p>
          ) : blocks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--line)] px-4 py-8 text-center text-sm text-[var(--muted)] lg:text-base">
              Todavía no hay bloques. Creá el primero con la modalidad que necesites.
            </p>
          ) : (
            <div className="space-y-8">
              {MODALITIES.map((modalityName) => {
                const items = grouped.get(modalityName) ?? [];
                if (items.length === 0) return null;
                return (
                  <div key={modalityName}>
                    <h3 className="font-display text-xl uppercase tracking-wide text-[var(--accent)] lg:text-2xl">
                      {modalityName}
                    </h3>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {items.map((block) => (
                        <div
                          key={block.id}
                          className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 lg:p-5"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-display text-xl uppercase tracking-wide text-[var(--ink)]">
                              {displayBlockTitle(block)}
                            </p>
                            <p className="mt-1 font-mono text-sm text-[var(--muted)]">
                              {(block.events?.length ?? 1) > 1
                                ? `${block.events?.length} fechas · actual ${block.eventId}`
                                : `Evento ${block.eventId}`}
                            </p>
                            <p className="mt-1 text-xs text-[var(--muted)] lg:text-sm">
                              Race Result solo lectura · acumulado por categoría
                            </p>
                          </div>
                          <div className="mt-auto flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => onOpen(block)}
                              className="rounded-lg bg-[var(--accent)] px-4 py-2 font-display text-sm uppercase tracking-wider text-[#1a1206] hover:bg-[var(--accent-2)]"
                            >
                              Abrir
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => void removeBlock(block)}
                                className="rounded-lg border border-[var(--line)] px-4 py-2 text-sm text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
                              >
                                Borrar
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
