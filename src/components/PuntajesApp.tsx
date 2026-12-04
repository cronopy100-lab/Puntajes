"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { GraphicsPanel } from "@/components/GraphicsPanel";
import { BRANDS } from "@/lib/brands";
import { DEFAULT_EVENT_ID, DEFAULT_EVENT_URL, parseEventRef } from "@/lib/event-id";
import { defaultGraphics } from "@/lib/graphics";
import {
  SCALE_LEGEND,
  assignedPoints,
  newRiderLastScoringRound,
  newRiderRuleLegend,
  pointsForPlace,
} from "@/lib/scoring";
import type { GraphicSettings, RankingResponse, RankingRow, SaveResult } from "@/lib/types";

type DraftRow = RankingRow & { draft: string; dirty: boolean };

function formatSync(iso: string | null): string {
  if (!iso) return "sin sincronizar";
  try {
    return new Date(iso).toLocaleString("es-PY", {
      dateStyle: "short",
      timeStyle: "medium",
      timeZone: "America/Asuncion",
    });
  } catch {
    return iso;
  }
}

function writeLabel(mode: RankingResponse["writeMode"], field: string | null) {
  if (mode === "raceresult") {
    return field
      ? `Los puntajes se escriben en Race Result (campo ${field}).`
      : "Los puntajes se escriben en Race Result.";
  }
  if (mode === "sample") {
    return "Datos de muestra: no hay conexión a Race Result. Los puntajes quedan solo en esta app.";
  }
  return "Clasificación de Race Result. Los puntajes se guardan como capa local (el ranking publicado no incluye un campo de puntos, o falta la clave API).";
}

function parseOptionalInt(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isInteger(n) ? n : null;
}

async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo leer la imagen");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.74);
}

async function pickImage(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      void compressImage(file).then(resolve).catch(() => resolve(null));
    };
    input.click();
  });
}

export function PuntajesApp() {
  const [eventInput, setEventInput] = useState(DEFAULT_EVENT_URL);
  const [eventId, setEventId] = useState(DEFAULT_EVENT_ID);
  const [contestId, setContestId] = useState<string>("");
  const [data, setData] = useState<RankingResponse | null>(null);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [roundCountInput, setRoundCountInput] = useState("");
  const [roundNumberInput, setRoundNumberInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [apiConfigured, setApiConfigured] = useState(false);
  const [simulated, setSimulated] = useState(false);
  const [graphics, setGraphics] = useState<GraphicSettings>(() => defaultGraphics("", "", null));

  const dirtyCount = useMemo(() => rows.filter((row) => row.dirty).length, [rows]);
  const roundCount = parseOptionalInt(roundCountInput);
  const roundNumber = parseOptionalInt(roundNumberInput);
  const contestName = data?.contests.find((c) => c.id === contestId)?.name ?? "";

  const applyRows = useCallback((body: RankingResponse) => {
    setData(body);
    setEventId(body.eventId);
    setContestId(body.contestId);
    setGraphics(body.graphics);
    setRoundCountInput(body.championship.roundCount == null ? "" : String(body.championship.roundCount));
    setRoundNumberInput(body.championship.roundNumber == null ? "" : String(body.championship.roundNumber));
    setRows(
      body.rows.map((row) => ({
        ...row,
        draft: row.points == null ? "" : String(row.points),
        dirty: false,
      })),
    );
  }, []);

  const load = useCallback(
    async (id: string, contest?: string, keepNotice?: string) => {
      setLoading(true);
      setError(null);
      if (!keepNotice) setNotice(null);
      try {
        const query = contest ? `?contest=${encodeURIComponent(contest)}` : "";
        const response = await fetch(`/api/events/${id}/ranking${query}`, { cache: "no-store" });
        const body = (await response.json()) as RankingResponse & { error?: string };
        if (!response.ok) throw new Error(body.error || "No se pudo cargar el evento");
        applyRows(body);
        if (keepNotice) {
          setNotice(keepNotice);
        } else if (body.sample) {
          setNotice(body.error || "Mostrando datos de muestra.");
        } else if (body.error) {
          setNotice(body.error);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al cargar");
      } finally {
        setLoading(false);
      }
    },
    [applyRows],
  );

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch("/api/status", { cache: "no-store" });
        const body = (await response.json()) as {
          defaultEventId?: string;
          apiConfigured?: boolean;
          simulated?: boolean;
        };
        if (response.ok) {
          setApiConfigured(Boolean(body.apiConfigured));
          setSimulated(Boolean(body.simulated));
          const id = body.defaultEventId || DEFAULT_EVENT_ID;
          setEventInput(`https://my.raceresult.com/${id}/`);
          await load(id);
          return;
        }
      } catch {
        /* fall through */
      }
      await load(DEFAULT_EVENT_ID);
    })();
  }, [load]);

  function openEvent(raw: string) {
    const id = parseEventRef(raw);
    if (!id) {
      setError("Pegá una URL my.raceresult.com/438079/ o el ID numérico del evento.");
      return;
    }
    setEventInput(`https://my.raceresult.com/${id}/`);
    void load(id);
  }

  function updateDraft(bib: string, value: string) {
    setRows((current) =>
      current.map((row) => {
        if (row.bib !== bib) return row;
        const original = row.points == null ? "" : String(row.points);
        return { ...row, draft: value, dirty: value.trim() !== original };
      }),
    );
  }

  function applyScale() {
    let blocked = 0;
    setRows((current) =>
      current.map((row) => {
        const points = assignedPoints(row.place ?? 0, row.isNew, roundCount, roundNumber);
        if (row.isNew && points === 0 && (row.place ?? 0) > 0) blocked += 1;
        const original = row.points == null ? "" : String(row.points);
        const draft = String(points);
        return { ...row, draft, dirty: draft !== original, blockedByNewRule: row.isNew && points === 0 };
      }),
    );
    const last = roundCount == null ? null : newRiderLastScoringRound(roundCount);
    setNotice(
      blocked > 0 && last != null
        ? `Escala aplicada. ${blocked} piloto(s) nuevo(s) en 0: con ${roundCount} fechas solo suman hasta la ${last}.ª.`
        : "Escala aplicada según el orden de llegada de Race Result. Revisá y guardá.",
    );
  }

  async function saveRules() {
    if (!eventId) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/events/${eventId}/championship`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          roundCount,
          roundNumber,
          contestId,
          contestName,
        }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "No se pudo guardar el reglamento");
      const legend = newRiderRuleLegend(roundCount);
      await load(eventId, contestId, legend);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar el reglamento");
    } finally {
      setSaving(false);
    }
  }

  async function toggleNuevo(row: DraftRow, isNew: boolean) {
    setRows((current) =>
      current.map((item) => (item.bib === row.bib ? { ...item, isNew, dirty: true } : item)),
    );
    if (!eventId) return;
    try {
      await fetch(`/api/events/${eventId}/championship`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contestId,
          contestName,
          nuevos: [{ name: row.name, isNew }],
        }),
      });
    } catch {
      setError("No se pudo marcar el piloto como nuevo.");
    }
  }

  async function saveMedia(
    row: DraftRow,
    patch: { photoData?: string | null; brandId?: string | null; logoData?: string | null },
  ) {
    setRows((current) =>
      current.map((item) =>
        item.bib === row.bib
          ? {
              ...item,
              photoData: patch.photoData !== undefined ? patch.photoData : item.photoData,
              brandId: patch.brandId !== undefined ? patch.brandId : item.brandId,
              logoData: patch.logoData !== undefined ? patch.logoData : item.logoData,
            }
          : item,
      ),
    );
    try {
      const response = await fetch(`/api/events/${eventId}/riders/media`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contestId,
          contestName,
          name: row.name,
          ...patch,
        }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "No se pudo guardar la foto o el logo");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de foto o logo");
    }
  }

  async function save() {
    if (!data) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        contestId: data.contestId,
        contestName,
        field: data.pointsField,
        roundCount,
        roundNumber,
        rows: rows.map((row) => ({
          bib: row.bib,
          participantId: row.participantId,
          name: row.name,
          isNew: row.isNew,
          points: row.draft.trim() === "" ? null : Number(row.draft),
        })),
      };
      const response = await fetch(`/api/events/${data.eventId}/scores`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json()) as SaveResult & { error?: string };
      if (!response.ok || !body.ok) {
        throw new Error(body.error || body.message || "No se pudo guardar");
      }
      await load(data.eventId, data.contestId, body.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[var(--panel)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-display text-[11px] uppercase tracking-[0.28em] text-[var(--accent)]">
                CRONOPY Paraguay
              </p>
              <h1 className="font-display text-3xl uppercase tracking-wide text-[var(--ink)] sm:text-4xl">
                Puntajes
              </h1>
              <p className="mt-1 max-w-xl text-sm text-[var(--muted)]">
                Actualizá los puntos de las competencias publicadas en{" "}
                <span className="text-[var(--ink)]">my.raceresult.com</span>. La clasificación vive en Race
                Result; acá se edita el puntaje.
              </p>
            </div>
            <div className="text-right text-xs text-[var(--muted)]">
              <p>Última sync: {formatSync(data?.lastSync ?? null)}</p>
              <p>
                {apiConfigured ? "Clave API configurada" : "Sin clave API (capa local)"}
                {simulated ? " · visor simulado" : ""}
              </p>
            </div>
          </div>

          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              openEvent(eventInput);
            }}
          >
            <label className="sr-only" htmlFor="event-ref">
              Evento Race Result
            </label>
            <input
              id="event-ref"
              value={eventInput}
              onChange={(event) => setEventInput(event.target.value)}
              placeholder="https://my.raceresult.com/438079/ o 438079"
              className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 font-mono text-sm text-[var(--ink)] outline-none ring-[var(--accent)] placeholder:text-[var(--muted)] focus:ring-2"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2.5 font-display text-sm uppercase tracking-wider text-[#1a1206] hover:bg-[var(--accent-2)]"
              disabled={loading}
            >
              Cargar evento
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4 rounded-lg border border-red-400/40 bg-red-950/40 px-3 py-2 text-sm text-red-100">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-sm text-[var(--ink)]">
            {notice}
          </div>
        )}

        <section className="mb-5 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl uppercase tracking-wide text-[var(--ink)]">
                {data?.eventName || "Evento"}
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                ID {eventId}
                {data?.eventUrl && (
                  <>
                    {" · "}
                    <a
                      className="text-[var(--accent)] underline-offset-2 hover:underline"
                      href={data.eventUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Abrir en Race Result
                    </a>
                  </>
                )}
                {data?.rankingLive ? " · clasificación en vivo" : " · datos de muestra"}
                {data?.eventOver ? " · evento cerrado" : ""}
              </p>
            </div>
            <p className="max-w-sm text-right text-xs leading-relaxed text-[var(--muted)]">
              {writeLabel(data?.writeMode ?? "overlay", data?.pointsField ?? null)}
            </p>
          </div>
          <p className="mt-3 text-xs text-[var(--muted)]">Escala: {SCALE_LEGEND}</p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                Fechas del campeonato (N)
              </span>
              <input
                inputMode="numeric"
                value={roundCountInput}
                onChange={(event) => setRoundCountInput(event.target.value)}
                placeholder="ej. 10"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                Esta fecha
              </span>
              <input
                inputMode="numeric"
                value={roundNumberInput}
                onChange={(event) => setRoundNumberInput(event.target.value)}
                placeholder="ej. 8"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono text-sm outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => void saveRules()}
                disabled={saving || loading}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] hover:border-[var(--accent)]"
              >
                Guardar reglamento
              </button>
            </div>
          </div>
          <p className="mt-2 text-xs text-[var(--muted)]">{newRiderRuleLegend(roundCount)}</p>
        </section>

        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <label className="block text-sm">
            <span className="mb-1 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
              Carrera / categoría
            </span>
            <select
              value={contestId}
              onChange={(event) => {
                const next = event.target.value;
                setContestId(next);
                if (eventId) void load(eventId, next);
              }}
              className="w-full min-w-64 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              {(data?.contests ?? []).map((contest) => (
                <option key={contest.id} value={contest.id}>
                  {contest.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={applyScale}
              disabled={loading || rows.length === 0}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-sm text-[var(--ink)] hover:border-[var(--accent)]"
            >
              Asignar escala
            </button>
            <button
              type="button"
              onClick={() => eventId && load(eventId, contestId)}
              disabled={loading}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2 text-sm text-[var(--ink)] hover:border-[var(--accent)]"
            >
              Sincronizar
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || loading || dirtyCount === 0}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 font-display text-sm uppercase tracking-wider text-[#1a1206] disabled:opacity-40"
            >
              {saving ? "Guardando…" : `Guardar${dirtyCount ? ` (${dirtyCount})` : ""}`}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
          <table className="w-full min-w-[980px] border-collapse text-sm">
            <thead className="bg-[var(--panel)] text-left text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">
              <tr>
                <th className="px-3 py-2">Pos</th>
                <th className="px-3 py-2">Nº</th>
                <th className="px-3 py-2">Piloto</th>
                <th className="px-3 py-2">Foto</th>
                <th className="px-3 py-2">Marca</th>
                <th className="px-3 py-2">Nuevo</th>
                <th className="px-3 py-2">Moto</th>
                <th className="px-3 py-2">Club</th>
                <th className="px-3 py-2">Vueltas</th>
                <th className="px-3 py-2">Tiempo</th>
                <th className="px-3 py-2">Puntaje</th>
                <th className="px-3 py-2">Escala</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td className="px-3 py-8 text-[var(--muted)]" colSpan={12}>
                    Cargando clasificación…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td className="px-3 py-8 text-[var(--muted)]" colSpan={12}>
                    No hay participantes en {contestName || "esta carrera"}.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const expected = assignedPoints(row.place ?? 0, row.isNew, roundCount, roundNumber);
                  const scale = pointsForPlace(row.place ?? 0);
                  return (
                    <tr
                      key={`${row.bib}-${row.participantId}`}
                      className={`border-t border-[var(--line)] ${row.dirty ? "bg-[var(--accent)]/8" : ""}`}
                    >
                      <td className="px-3 py-2 font-display text-base text-[var(--accent)]">
                        {row.placeLabel || "—"}
                      </td>
                      <td className="px-3 py-2 font-mono">{row.number || row.bib}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-[var(--ink)]">{row.name || "—"}</div>
                        <div className="text-xs text-[var(--muted)]">
                          Dorsal {row.bib}
                          {row.city ? ` · ${row.city}` : ""}
                          {row.isNew && expected === 0 && scale > 0 ? " · no suma esta fecha" : ""}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="text-xs text-[var(--accent)] underline-offset-2 hover:underline"
                          onClick={async () => {
                            const photoData = await pickImage();
                            if (photoData) await saveMedia(row, { photoData });
                          }}
                        >
                          {row.photoData ? "Cambiar" : "Subir"}
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <BrandMark brandId={row.brandId} logoData={row.logoData} size={22} />
                          <select
                            value={row.brandId || "otro"}
                            onChange={(event) => void saveMedia(row, { brandId: event.target.value })}
                            className="max-w-28 rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1 text-xs"
                          >
                            {BRANDS.map((brand) => (
                              <option key={brand.id} value={brand.id}>
                                {brand.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="text-xs text-[var(--muted)] hover:text-[var(--accent)]"
                            onClick={async () => {
                              const logoData = await pickImage();
                              if (logoData) await saveMedia(row, { logoData });
                            }}
                          >
                            Logo
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <label className="inline-flex items-center gap-2 text-xs text-[var(--muted)]">
                          <input
                            type="checkbox"
                            checked={row.isNew}
                            onChange={(event) => void toggleNuevo(row, event.target.checked)}
                          />
                          Nuevo
                        </label>
                      </td>
                      <td className="px-3 py-2">{row.bike || "—"}</td>
                      <td className="px-3 py-2">{row.club || "—"}</td>
                      <td className="px-3 py-2 font-mono">{row.laps || "—"}</td>
                      <td className="px-3 py-2 font-mono">
                        {row.time || "—"}
                        {row.gap ? (
                          <span className="ml-1 text-xs text-[var(--muted)]">{row.gap}</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          inputMode="numeric"
                          value={row.draft}
                          onChange={(event) => updateDraft(row.bib, event.target.value)}
                          className="w-20 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-mono text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                          aria-label={`Puntaje de ${row.name}`}
                        />
                      </td>
                      <td className="px-3 py-2 font-mono text-[var(--muted)]">{expected}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-[var(--muted)]">
          Posición y tiempos salen de Race Result y no se editan. Marcá «Nuevo» para que el piloto no
          sume después de las primeras N−4 fechas. Asignar escala aplica el puesto y esa regla. Foto y
          logo de moto se usan en las tarjetas MXGP.
        </p>
        <GraphicsPanel
          eventId={eventId}
          contestName={contestName}
          rows={rows}
          graphics={graphics}
          onChange={setGraphics}
        />
      </main>
    </div>
  );
}
