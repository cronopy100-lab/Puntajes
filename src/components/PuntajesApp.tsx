"use client";

import { useCallback, useMemo, useState } from "react";
import { BrandLogosPanel } from "@/components/BrandLogosPanel";
import { BrandMark } from "@/components/BrandMark";
import { ChampionshipStandings } from "@/components/ChampionshipStandings";
import { GraphicsPanel } from "@/components/GraphicsPanel";
import { ModalityHub } from "@/components/ModalityHub";
import { SessionBar } from "@/components/SessionBar";
import { BRANDS } from "@/lib/brands";
import type { AppUser } from "@/lib/auth-types";
import { DEFAULT_EVENT_ID, DEFAULT_EVENT_URL, parseEventRef } from "@/lib/event-id";
import { defaultGraphics } from "@/lib/graphics";
import { displayBlockTitle, type ModalityBlock } from "@/lib/modality-constants";
import {
  SCALE_LEGEND,
  assignedPoints,
  newRiderLastScoringRound,
  newRiderRuleLegend,
  pointsForPlace,
} from "@/lib/scoring";
import type { GraphicSettings, RankingResponse, RankingRow, SaveResult } from "@/lib/types";
import { useMediaQuery } from "@/lib/use-media-query";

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

function writeLabel(mode: RankingResponse["writeMode"]) {
  if (mode === "sample") {
    return "Datos de muestra: no hay conexión a Race Result. Los puntajes quedan solo en esta app.";
  }
  return "Race Result es solo lectura. Los puntajes del campeonato se guardan en esta app.";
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

function RiderCard({
  row,
  expected,
  scale,
  canEdit,
  onDraft,
  onToggleNuevo,
  onSaveMedia,
}: {
  row: DraftRow;
  expected: number;
  scale: number;
  canEdit: boolean;
  onDraft: (bib: string, value: string) => void;
  onToggleNuevo: (row: DraftRow, isNew: boolean) => void;
  onSaveMedia: (
    row: DraftRow,
    patch: { photoData?: string | null; brandId?: string | null; logoData?: string | null },
  ) => Promise<void>;
}) {
  return (
    <article
      className={`rounded-xl border border-[var(--line)] bg-[var(--panel)] p-3.5 ${
        row.dirty ? "ring-1 ring-[var(--accent)]/50" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="w-11 shrink-0 text-center">
          <div className="font-display text-2xl leading-none text-[var(--accent)]">
            {row.placeLabel || "—"}
          </div>
          <div className="mt-1 font-mono text-xs text-[var(--muted)]">#{row.number || row.bib}</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-base font-medium text-[var(--ink)]">{row.name || "—"}</h3>
              <p className="text-sm text-[var(--muted)]">
                {row.bike || "Sin moto"}
                {row.club ? ` · ${row.club}` : ""}
                {row.isNew && expected === 0 && scale > 0 ? " · no suma esta fecha" : ""}
              </p>
            </div>
            <BrandMark brandId={row.brandId} logoData={row.logoData} size={28} />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-[var(--muted)]">
            <div>
              <span className="uppercase tracking-[0.12em]">Vueltas</span>
              <div className="font-mono text-sm text-[var(--ink)]">{row.laps || "—"}</div>
            </div>
            <div>
              <span className="uppercase tracking-[0.12em]">Tiempo</span>
              <div className="font-mono text-sm text-[var(--ink)]">
                {row.time || "—"}
                {row.gap ? <span className="ml-1 text-[var(--muted)]">{row.gap}</span> : null}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="mb-1 block text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
                Puntaje
              </span>
              {canEdit ? (
                <input
                  inputMode="numeric"
                  value={row.draft}
                  onChange={(event) => onDraft(row.bib, event.target.value)}
                  className="w-20 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-2 font-mono text-base text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  aria-label={`Puntaje de ${row.name}`}
                />
              ) : (
                <div className="w-20 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-2 font-mono text-base text-[var(--ink)]">
                  {row.draft || "—"}
                </div>
              )}
            </label>
            <div className="pb-2 font-mono text-sm text-[var(--muted)]">Escala {expected}</div>
            {canEdit ? (
              <label className="ml-auto inline-flex items-center gap-2 pb-2 text-sm text-[var(--muted)]">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={row.isNew}
                  onChange={(event) => void onToggleNuevo(row, event.target.checked)}
                />
                Nuevo
              </label>
            ) : row.isNew ? (
              <div className="ml-auto pb-2 text-sm text-[var(--muted)]">Nuevo</div>
            ) : null}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
            {canEdit ? (
              <button
                type="button"
                className="text-sm text-[var(--accent)] underline-offset-2 hover:underline"
                onClick={async () => {
                  const photoData = await pickImage();
                  if (photoData) await onSaveMedia(row, { photoData });
                }}
              >
                {row.photoData ? "Cambiar foto del piloto" : "Subir foto del piloto"}
              </button>
            ) : row.photoData ? (
              <span className="text-sm text-[var(--muted)]">Foto cargada</span>
            ) : null}
            {canEdit ? (
              <select
                value={row.brandId || "otro"}
                onChange={(event) => void onSaveMedia(row, { brandId: event.target.value })}
                className="rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-sm"
                aria-label={`Marca de ${row.name}`}
              >
                {BRANDS.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm text-[var(--muted)]">
                {BRANDS.find((brand) => brand.id === row.brandId)?.name || "Sin marca"}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function PuntajesApp({
  user,
  onLogout,
}: {
  user: AppUser;
  onLogout: () => void;
}) {
  const isAdmin = user.role === "admin";
  const [activeBlock, setActiveBlock] = useState<ModalityBlock | null>(null);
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
  const [graphics, setGraphics] = useState<GraphicSettings>(() => defaultGraphics("", "", null));
  const [standingsTick, setStandingsTick] = useState(0);
  const [logoByBrand, setLogoByBrand] = useState<Record<string, string>>({});
  const [mediaBusy, setMediaBusy] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const blockId = activeBlock?.id ?? null;
  const blockEvents = activeBlock?.events ?? [];

  const dirtyCount = useMemo(() => rows.filter((row) => row.dirty).length, [rows]);
  const roundCount = parseOptionalInt(roundCountInput);
  const roundNumber = parseOptionalInt(roundNumberInput);
  const contestName = data?.contests.find((c) => c.id === contestId)?.name ?? "";
  const usedBrandIds = useMemo(
    () => [...new Set(rows.map((row) => row.brandId).filter((id): id is string => Boolean(id)))],
    [rows],
  );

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
    setLogoByBrand((prev) => {
      const next = { ...prev };
      for (const row of body.rows) {
        if (row.brandId && row.logoData) next[row.brandId] = row.logoData;
      }
      return next;
    });
  }, []);

  const load = useCallback(
    async (id: string, contest?: string, keepNotice?: string, championshipBlockId?: string | null) => {
      setLoading(true);
      setError(null);
      if (!keepNotice) setNotice(null);
      try {
        const params = new URLSearchParams();
        if (contest) params.set("contest", contest);
        const champ = championshipBlockId === undefined ? blockId : championshipBlockId;
        if (champ) params.set("block", champ);
        const query = params.toString() ? `?${params.toString()}` : "";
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
    [applyRows, blockId],
  );

  function openBlock(block: ModalityBlock) {
    setActiveBlock(block);
    setEventInput(`https://my.raceresult.com/${block.eventId}/`);
    setEventId(block.eventId);
    setData(null);
    setRows([]);
    setError(null);
    setNotice(null);
    void load(block.eventId, undefined, undefined, block.id);
  }

  function backToModalities() {
    setActiveBlock(null);
    setData(null);
    setRows([]);
    setError(null);
    setNotice(null);
  }

  async function openEvent(raw: string) {
    if (!isAdmin) {
      setError("Solo el administrador puede sumar fechas.");
      return;
    }
    const id = parseEventRef(raw);
    if (!id) {
      setError("Pegá una URL my.raceresult.com/438079/ o el ID numérico del evento.");
      return;
    }
    setEventInput(`https://my.raceresult.com/${id}/`);
    if (activeBlock) {
      try {
        const response = await fetch(`/api/blocks/${activeBlock.id}/events`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventRef: id, setCurrent: true }),
        });
        const body = (await response.json()) as { block?: ModalityBlock; error?: string };
        if (!response.ok || !body.block) {
          throw new Error(body.error || "No se pudo agregar la fecha al bloque");
        }
        setActiveBlock(body.block);
        setStandingsTick((value) => value + 1);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al actualizar el bloque");
        return;
      }
    }
    void load(id);
  }

  async function selectBlockEvent(id: string) {
    if (!activeBlock) return;
    setEventInput(`https://my.raceresult.com/${id}/`);
    setEventId(id);
    if (isAdmin) {
      try {
        const response = await fetch(`/api/blocks/${activeBlock.id}/events`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventRef: id, setCurrent: true }),
        });
        const body = (await response.json()) as { block?: ModalityBlock; error?: string };
        if (response.ok && body.block) setActiveBlock(body.block);
      } catch {
        /* keep local selection */
      }
    }
    void load(id);
  }

  async function removeBlockEvent(id: string) {
    if (!activeBlock) return;
    if ((activeBlock.events?.length ?? 0) <= 1) {
      setError("El bloque necesita al menos una fecha.");
      return;
    }
    const ok = window.confirm(
      `¿Quitar el evento ${id} de este bloque? Los puntajes guardados no se borran.`,
    );
    if (!ok) return;
    try {
      const response = await fetch(
        `/api/blocks/${activeBlock.id}/events?eventId=${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );
      const body = (await response.json()) as { block?: ModalityBlock; error?: string };
      if (!response.ok || !body.block) throw new Error(body.error || "No se pudo quitar la fecha");
      setActiveBlock(body.block);
      setStandingsTick((value) => value + 1);
      const nextId = body.block.eventId;
      setEventInput(`https://my.raceresult.com/${nextId}/`);
      void load(nextId, undefined, undefined, body.block.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al quitar la fecha");
    }
  }

  if (!activeBlock) {
    return <ModalityHub onOpen={openBlock} user={user} onLogout={onLogout} />;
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
          blockId,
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
          blockId,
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
    setMediaBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/events/${eventId}/riders/media`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contestId,
          contestName,
          blockId,
          name: row.name,
          ...patch,
        }),
      });
      const body = (await response.json()) as {
        error?: string;
        brandId?: string | null;
        logoData?: string | null;
        photoData?: string | null;
      };
      if (!response.ok) throw new Error(body.error || "No se pudo guardar la foto o el logo");

      const nextBrand = body.brandId ?? patch.brandId ?? row.brandId;
      const nextPhoto =
        patch.photoData !== undefined ? (body.photoData ?? patch.photoData) : row.photoData;
      const nextLogo =
        body.logoData ??
        (nextBrand ? logoByBrand[nextBrand] : null) ??
        (nextBrand === row.brandId ? row.logoData : null);

      if (nextBrand && body.logoData) {
        setLogoByBrand((prev) => ({ ...prev, [nextBrand]: body.logoData as string }));
      }

      setRows((current) =>
        current.map((item) => {
          if (item.bib === row.bib) {
            return {
              ...item,
              photoData: nextPhoto ?? null,
              brandId: nextBrand ?? item.brandId,
              logoData: nextLogo ?? null,
            };
          }
          if (nextBrand && body.logoData && item.brandId === nextBrand) {
            return { ...item, logoData: body.logoData as string };
          }
          return item;
        }),
      );
      setNotice(
        patch.photoData
          ? "Foto del piloto guardada. Se reutiliza en este campeonato."
          : patch.brandId
            ? "Marca del piloto actualizada."
            : "Medios actualizados.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de foto o logo");
    } finally {
      setMediaBusy(false);
    }
  }

  async function uploadBrandLogo(brandId: string) {
    const logoData = await pickImage();
    if (!logoData || !eventId) return;
    setMediaBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/events/${eventId}/brands/logo`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brandId, logoData, blockId }),
      });
      const body = (await response.json()) as { error?: string; logoData?: string };
      if (!response.ok) throw new Error(body.error || "No se pudo guardar el logo de marca");
      const saved = body.logoData || logoData;
      setLogoByBrand((prev) => ({ ...prev, [brandId]: saved }));
      setRows((current) =>
        current.map((item) => (item.brandId === brandId ? { ...item, logoData: saved } : item)),
      );
      setNotice("Logo de marca guardado. Se reutiliza en podio y gráficos MXGP.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar el logo");
    } finally {
      setMediaBusy(false);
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
        blockId,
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
      setStandingsTick((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  const fechasPanel = (
    <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 lg:p-5">
      <h2 className="font-display text-xl uppercase tracking-wide text-[var(--ink)] lg:text-2xl">
        Fechas del bloque
      </h2>
      <p className="mt-1 text-sm text-[var(--muted)] lg:text-base">
        Cada evento que cargues se suma al campeonato. El acumulado junta los puntos de todas estas
        fechas por categoría.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {blockEvents.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Sin fechas todavía.</p>
        ) : (
          blockEvents.map((item, index) => {
            const active = item.eventId === eventId;
            return (
              <div
                key={item.eventId}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--ink)]"
                    : "border-[var(--line)] text-[var(--muted)]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => void selectBlockEvent(item.eventId)}
                  className="font-mono text-sm hover:text-[var(--ink)]"
                  title={`Abrir evento ${item.eventId}`}
                >
                  {item.label?.trim() || `Fecha ${index + 1}`} · {item.eventId}
                </button>
                {isAdmin && blockEvents.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void removeBlockEvent(item.eventId)}
                    className="ml-1 rounded px-1 text-xs text-[var(--muted)] hover:text-red-200"
                    aria-label={`Quitar evento ${item.eventId}`}
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );

  const standingsPanel =
    blockId && contestName ? (
      <ChampionshipStandings
        blockId={blockId}
        contestName={contestName}
        refreshKey={standingsTick}
        mediaRows={rows}
        seedGraphics={graphics}
      />
    ) : null;

  const toolbar = (
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-4">
        <label className="block text-sm lg:min-w-[18rem] lg:text-base">
          <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
            Carrera / categoría
          </span>
          <select
            value={contestId}
            onChange={(event) => {
              const next = event.target.value;
              setContestId(next);
              if (eventId) void load(eventId, next);
            }}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
          >
            {(data?.contests ?? []).map((contest) => (
              <option key={contest.id} value={contest.id}>
                {contest.name}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={applyScale}
              disabled={loading || rows.length === 0}
              className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-sm text-[var(--ink)] hover:border-[var(--accent)] lg:text-base"
            >
              Asignar escala
            </button>
          )}
          <button
            type="button"
            onClick={() => eventId && load(eventId, contestId)}
            disabled={loading}
            className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-sm text-[var(--ink)] hover:border-[var(--accent)] lg:text-base"
          >
            Actualizar
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || loading || dirtyCount === 0}
              className="col-span-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 font-display text-sm uppercase tracking-wider text-[#1a1206] disabled:opacity-40 sm:col-span-1 lg:text-base"
            >
              {saving ? "Guardando…" : `Guardar${dirtyCount ? ` (${dirtyCount})` : ""}`}
            </button>
          )}
        </div>
      </div>
  );

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[var(--panel)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:px-6 lg:max-w-[1400px] lg:gap-5 lg:px-8 lg:py-7">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-6">
            <div className="max-w-2xl lg:max-w-3xl">
              <button
                type="button"
                onClick={backToModalities}
                className="mb-2 text-sm text-[var(--accent)] underline-offset-2 hover:underline lg:text-base"
              >
                ← Modalidades
              </button>
              <p className="font-display text-xs uppercase tracking-[0.28em] text-[var(--accent)] lg:text-sm">
                {activeBlock.modality}
              </p>
              <h1 className="font-display text-3xl uppercase tracking-wide text-[var(--ink)] sm:text-4xl lg:text-5xl xl:text-6xl">
                {displayBlockTitle(activeBlock)}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)] lg:text-lg">
                {isAdmin
                  ? "Cargá cada fecha del campeonato desde my.raceresult.com. Race Result es solo lectura; los puntos se guardan acá y se acumulan por piloto y categoría."
                  : "Consultá fechas, standings, reportes y gráficos. Race Result es solo lectura."}
              </p>
            </div>
            <div className="flex flex-col gap-3 lg:items-end">
              <SessionBar user={user} onLogout={onLogout} />
              <div className="text-xs leading-relaxed text-[var(--muted)] lg:text-right lg:text-sm">
                <p>Última sync: {formatSync(data?.lastSync ?? null)}</p>
                <p>Race Result solo lectura</p>
              </div>
            </div>
          </div>

          {isAdmin && (
            <form
              className="flex flex-col gap-2 lg:max-w-3xl lg:flex-row lg:gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void openEvent(eventInput);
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
                className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-sm text-[var(--ink)] outline-none ring-[var(--accent)] placeholder:text-[var(--muted)] focus:ring-2 lg:py-3 lg:text-base"
              />
              <button
                type="submit"
                className="rounded-lg bg-[var(--accent)] px-5 py-2.5 font-display text-sm uppercase tracking-wider text-[#1a1206] hover:bg-[var(--accent-2)] lg:px-6 lg:py-3 lg:text-base"
                disabled={loading}
              >
                Cargar / sumar fecha
              </button>
            </form>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:max-w-[1400px] lg:px-8 lg:py-10">
        {error && (
          <div className="mb-4 rounded-lg border border-red-400/40 bg-red-950/40 px-3.5 py-2.5 text-sm text-red-100 lg:text-base">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5 text-sm text-[var(--ink)] lg:text-base">
            {notice}
          </div>
        )}

        {/* Compact single-column: phone + tablet (<1024px) */}
        {!isDesktop && (
        <div className="space-y-5">
          {fechasPanel}
          {standingsPanel}
          <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4">
            <h2 className="font-display text-2xl uppercase tracking-wide text-[var(--ink)]">
              {data?.eventName || "Evento"}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--muted)]">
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
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              {writeLabel(data?.writeMode ?? "overlay")}
            </p>
            <p className="mt-3 text-sm text-[var(--muted)]">Escala: {SCALE_LEGEND}</p>

            {isAdmin ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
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
                <div className="sm:col-span-2">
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
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 text-sm text-[var(--muted)]">
                <p>
                  Fechas del campeonato:{" "}
                  <span className="font-mono text-[var(--ink)]">{roundCountInput || "—"}</span>
                </p>
                <p>
                  Esta fecha:{" "}
                  <span className="font-mono text-[var(--ink)]">{roundNumberInput || "—"}</span>
                </p>
              </div>
            )}
            <p className="mt-2 text-xs text-[var(--muted)]">{newRiderRuleLegend(roundCount)}</p>
          </section>

          {toolbar}

          {loading && rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--muted)]">Cargando clasificación…</p>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--muted)]">
              No hay participantes en {contestName || "esta carrera"}.
            </p>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => {
                const expected = assignedPoints(row.place ?? 0, row.isNew, roundCount, roundNumber);
                const scale = pointsForPlace(row.place ?? 0);
                return (
                  <RiderCard
                    key={`${row.bib}-${row.participantId}`}
                    row={row}
                    expected={expected}
                    scale={scale}
                    canEdit={isAdmin}
                    onDraft={updateDraft}
                    onToggleNuevo={toggleNuevo}
                    onSaveMedia={saveMedia}
                  />
                );
              })}
            </div>
          )}

          <p className="text-xs text-[var(--muted)]">
            {isAdmin
              ? "Posición y tiempos salen de Race Result y no se editan. Marcá «Nuevo» para que el piloto no sume después de las primeras N−4 fechas. Asignar escala aplica el puesto y esa regla. La foto del piloto y el logo de marca (sección abajo) se reutilizan en el podio 1–5 y gráficos MXGP."
              : "Vista de consulta: posición, tiempos y puntajes guardados. Podés exportar y compartir gráficos; no hay edición."}
          </p>
        </div>
        )}

        {/* Wide multi-column: laptop / desktop ≥1024px */}
        {isDesktop && (
        <div className="space-y-5">
          {fechasPanel}
          {standingsPanel}
          <div className="grid grid-cols-[minmax(250px,280px)_minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(280px,320px)_minmax(0,1fr)] xl:gap-7">
            <aside className="space-y-5">
              <section className="sticky top-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-5 xl:p-6">
                <h2 className="font-display text-2xl uppercase tracking-wide text-[var(--ink)] xl:text-3xl">
                  {data?.eventName || "Evento"}
                </h2>
                <p className="mt-2 text-sm text-[var(--muted)] xl:text-base">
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
                        Race Result
                      </a>
                    </>
                  )}
                </p>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {data?.rankingLive ? "Clasificación en vivo" : "Datos de muestra"}
                  {data?.eventOver ? " · evento cerrado" : ""}
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
                  {writeLabel(data?.writeMode ?? "overlay")}
                </p>
                <p className="mt-5 border-t border-[var(--line)] pt-4 text-sm leading-relaxed text-[var(--muted)]">
                  Escala: {SCALE_LEGEND}
                </p>

                {isAdmin ? (
                  <div className="mt-5 space-y-4">
                    <label className="block text-base">
                      <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                        Fechas del campeonato (N)
                      </span>
                      <input
                        inputMode="numeric"
                        value={roundCountInput}
                        onChange={(event) => setRoundCountInput(event.target.value)}
                        placeholder="ej. 10"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                    </label>
                    <label className="block text-base">
                      <span className="mb-1.5 block text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                        Esta fecha
                      </span>
                      <input
                        inputMode="numeric"
                        value={roundNumberInput}
                        onChange={(event) => setRoundNumberInput(event.target.value)}
                        placeholder="ej. 8"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 font-mono text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void saveRules()}
                      disabled={saving || loading}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-base text-[var(--ink)] hover:border-[var(--accent)]"
                    >
                      Guardar reglamento
                    </button>
                  </div>
                ) : (
                  <div className="mt-5 space-y-2 text-sm text-[var(--muted)]">
                    <p>
                      Fechas del campeonato:{" "}
                      <span className="font-mono text-[var(--ink)]">{roundCountInput || "—"}</span>
                    </p>
                    <p>
                      Esta fecha:{" "}
                      <span className="font-mono text-[var(--ink)]">{roundNumberInput || "—"}</span>
                    </p>
                  </div>
                )}
                <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">{newRiderRuleLegend(roundCount)}</p>
              </section>
            </aside>

            <div className="min-w-0 space-y-5">
              {toolbar}

              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full min-w-0 table-fixed border-collapse text-base">
                  <colgroup>
                    <col className="w-[3.25rem]" />
                    <col className="w-[3.75rem]" />
                    <col />
                    <col className="w-[5.5rem]" />
                    <col className="w-[3.75rem]" />
                    <col className="w-[2.75rem]" />
                    <col className="w-[9rem]" />
                    <col className="w-[3rem]" />
                  </colgroup>
                  <thead className="bg-[var(--panel)] text-left text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                    <tr>
                      <th className="whitespace-nowrap px-2.5 py-3.5">Pos</th>
                      <th className="whitespace-nowrap px-2.5 py-3.5">Nº</th>
                      <th className="px-2.5 py-3.5">Piloto</th>
                      <th className="whitespace-nowrap px-2.5 py-3.5" title="Puntaje">
                        Pts
                      </th>
                      <th className="whitespace-nowrap px-2.5 py-3.5" title="Escala">
                        Esc
                      </th>
                      <th className="whitespace-nowrap px-2.5 py-3.5" title="Piloto nuevo">
                        N
                      </th>
                      <th className="px-2.5 py-3.5">Marca</th>
                      <th className="whitespace-nowrap px-2.5 py-3.5" title="Vueltas">
                        V
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && rows.length === 0 ? (
                      <tr>
                        <td className="px-2.5 py-10 text-[var(--muted)]" colSpan={8}>
                          Cargando clasificación…
                        </td>
                      </tr>
                    ) : rows.length === 0 ? (
                      <tr>
                        <td className="px-2.5 py-10 text-[var(--muted)]" colSpan={8}>
                          No hay participantes en {contestName || "esta carrera"}.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => {
                        const expected = assignedPoints(
                          row.place ?? 0,
                          row.isNew,
                          roundCount,
                          roundNumber,
                        );
                        const scale = pointsForPlace(row.place ?? 0);
                        return (
                          <tr
                            key={`${row.bib}-${row.participantId}`}
                            className={`border-t border-[var(--line)] ${row.dirty ? "bg-[var(--accent)]/8" : ""}`}
                          >
                            <td className="px-2.5 py-3 font-display text-lg text-[var(--accent)]">
                              {row.placeLabel || "—"}
                            </td>
                            <td className="px-2.5 py-3 font-mono text-sm">{row.number || row.bib}</td>
                            <td className="min-w-0 px-2.5 py-3">
                              <div className="truncate text-[1.05rem] font-medium leading-snug text-[var(--ink)]">
                                {row.name || "—"}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[var(--muted)]">
                                <span className="truncate">
                                  {row.city || `Dorsal ${row.bib}`}
                                  {row.isNew && expected === 0 && scale > 0
                                    ? " · no suma"
                                    : ""}
                                </span>
                                <span className="truncate font-mono">
                                  {[row.time, row.gap].filter(Boolean).join(" ") || null}
                                </span>
                                <span className="truncate">
                                  {[row.bike, row.club].filter(Boolean).join(" · ") || null}
                                </span>
                                {isAdmin ? (
                                  <button
                                    type="button"
                                    className="text-[var(--accent)] underline-offset-2 hover:underline"
                                    onClick={async () => {
                                      const photoData = await pickImage();
                                      if (photoData) await saveMedia(row, { photoData });
                                    }}
                                  >
                                    {row.photoData ? "Cambiar foto" : "Subir foto"}
                                  </button>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-2.5 py-3">
                              {isAdmin ? (
                                <input
                                  inputMode="numeric"
                                  value={row.draft}
                                  onChange={(event) => updateDraft(row.bib, event.target.value)}
                                  className="w-16 rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 font-mono text-base text-[var(--ink)] outline-none focus:ring-2 focus:ring-[var(--accent)]"
                                  aria-label={`Puntaje de ${row.name}`}
                                />
                              ) : (
                                <span className="font-mono text-base">{row.draft || "—"}</span>
                              )}
                            </td>
                            <td className="px-2.5 py-3 font-mono text-sm text-[var(--muted)]">
                              {expected}
                            </td>
                            <td className="px-2.5 py-3 text-center">
                              {isAdmin ? (
                                <input
                                  type="checkbox"
                                  className="h-4 w-4"
                                  checked={row.isNew}
                                  onChange={(event) => void toggleNuevo(row, event.target.checked)}
                                  aria-label={`Marcar ${row.name} como nuevo`}
                                />
                              ) : (
                                <span className="text-sm text-[var(--muted)]">{row.isNew ? "Sí" : "—"}</span>
                              )}
                            </td>
                            <td className="px-2.5 py-3">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <BrandMark brandId={row.brandId} logoData={row.logoData} size={20} />
                                {isAdmin ? (
                                  <select
                                    value={row.brandId || "otro"}
                                    onChange={(event) =>
                                      void saveMedia(row, { brandId: event.target.value })
                                    }
                                    className="min-w-0 flex-1 rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1 text-xs"
                                    aria-label={`Marca de ${row.name}`}
                                  >
                                    {BRANDS.map((brand) => (
                                      <option key={brand.id} value={brand.id}>
                                        {brand.name}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="truncate text-xs text-[var(--muted)]">
                                    {BRANDS.find((brand) => brand.id === row.brandId)?.name || "—"}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-2.5 py-3 font-mono text-sm">{row.laps || "—"}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <p className="text-sm leading-relaxed text-[var(--muted)]">
                {isAdmin
                  ? "Posición y tiempos salen de Race Result y no se editan. Marcá «Nuevo» para que el piloto no sume después de las primeras N−4 fechas. Asignar escala aplica el puesto y esa regla. Subí la foto una vez por piloto; el logo una vez por marca (sección abajo). Se reutilizan en el podio 1–5 y gráficos MXGP."
                  : "Vista de consulta: posición, tiempos y puntajes guardados. Podés exportar y compartir gráficos; no hay edición."}
              </p>
            </div>
          </div>
        </div>
        )}

        <div className="mt-8 lg:mt-10">
          <BrandLogosPanel
            logos={logoByBrand}
            usedBrandIds={usedBrandIds}
            busy={mediaBusy || loading || !eventId}
            canEdit={isAdmin}
            onUpload={uploadBrandLogo}
          />
        </div>

        <GraphicsPanel
          eventId={eventId}
          contestName={contestName}
          rows={rows}
          graphics={graphics}
          canEdit={isAdmin}
          onChange={setGraphics}
        />
      </main>
    </div>
  );
}
