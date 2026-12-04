"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChampionshipGraphics } from "@/components/ChampionshipGraphics";
import { downloadChampionshipReportPdf } from "@/lib/championship-report";
import type { BlockStandings, GraphicSettings, RankingRow } from "@/lib/types";

export function ChampionshipStandings({
  blockId,
  contestName,
  refreshKey,
  mediaRows,
  seedGraphics,
}: {
  blockId: string;
  contestName: string;
  refreshKey: number;
  mediaRows?: Array<Pick<RankingRow, "name" | "number" | "photoData" | "brandId" | "logoData">>;
  seedGraphics?: GraphicSettings | null;
}) {
  const [standings, setStandings] = useState<BlockStandings | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (contestName.trim()) params.set("contest", contestName);
      const query = params.toString() ? `?${params.toString()}` : "";
      const response = await fetch(`/api/blocks/${blockId}/standings${query}`, {
        cache: "no-store",
      });
      const body = (await response.json()) as { standings?: BlockStandings; error?: string };
      if (!response.ok || !body.standings) {
        throw new Error(body.error || "No se pudo cargar el acumulado");
      }
      setStandings(body.standings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar el acumulado");
    } finally {
      setLoading(false);
    }
  }, [blockId, contestName]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const contest = useMemo(() => {
    if (!standings) return null;
    if (standings.contests.length === 0) return null;
    return standings.contests[0];
  }, [standings]);

  async function exportReport() {
    if (!standings || !contest) return;
    setExporting(true);
    setNotice(null);
    setError(null);
    try {
      await downloadChampionshipReportPdf({
        title: standings.title,
        modality: standings.modality,
        contestName: contest.contestName || contestName,
        events: standings.events,
        riders: contest.riders,
      });
      setNotice("Reporte PDF del campeonato descargado (puntos por fecha + total).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo exportar el reporte");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 lg:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl uppercase tracking-wide text-[var(--ink)] lg:text-3xl">
            Clasificación del campeonato
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)] lg:text-base">
            Tabla oficial con puntos de cada fecha y total acumulado para{" "}
            <span className="text-[var(--ink)]">{contestName || "esta categoría"}</span>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-lg border border-[var(--line)] px-3.5 py-2 text-sm text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-40 lg:text-base"
          >
            {loading ? "Actualizando…" : "Actualizar acumulado"}
          </button>
          <button
            type="button"
            onClick={() => void exportReport()}
            disabled={exporting || !contest}
            className="rounded-lg bg-[var(--accent)] px-3.5 py-2 font-display text-sm uppercase tracking-wider text-[#1a1206] disabled:opacity-40 lg:text-base"
          >
            {exporting ? "Exportando…" : "Reporte PDF"}
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-red-400/40 bg-red-950/40 px-3 py-2 text-sm text-red-100">
          {error}
        </p>
      )}
      {notice && (
        <p className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)]">
          {notice}
        </p>
      )}

      {!error && standings && standings.events.length === 0 && (
        <p className="mt-4 text-sm text-[var(--muted)] lg:text-base">
          Este bloque todavía no tiene fechas cargadas.
        </p>
      )}

      {!error && standings && standings.events.length > 0 && !contest && (
        <p className="mt-4 text-sm text-[var(--muted)] lg:text-base">
          Todavía no hay puntos guardados para {contestName || "esta categoría"}. Asigná la escala y
          guardá en cada fecha para armar el acumulado.
        </p>
      )}

      {contest && standings && (
        <>
          <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--line)]">
            <table className="w-full min-w-[28rem] border-collapse text-sm lg:text-base">
              <thead className="bg-[var(--bg)] text-left text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3">Pos</th>
                  <th className="px-3 py-3">Piloto</th>
                  {standings.events.map((event) => (
                    <th
                      key={event.eventId}
                      className="whitespace-nowrap px-3 py-3 text-right"
                      title={`Evento ${event.eventId}`}
                    >
                      {event.label}
                    </th>
                  ))}
                  <th className="whitespace-nowrap px-3 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {contest.riders.map((rider) => (
                  <tr key={rider.riderKey} className="border-t border-[var(--line)]">
                    <td className="px-3 py-2.5 font-display text-lg text-[var(--accent)]">
                      {rider.place}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[var(--ink)]">{rider.name}</td>
                    {standings.events.map((event) => {
                      const value = rider.byEvent[event.eventId];
                      return (
                        <td
                          key={event.eventId}
                          className="px-3 py-2.5 text-right font-mono text-[var(--muted)]"
                        >
                          {value == null ? "—" : value}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2.5 text-right font-mono text-base font-medium text-[var(--ink)]">
                      {rider.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ChampionshipGraphics
            key={`${standings.blockId}-${contest.contestKey}-${standings.events.length}`}
            title={standings.title}
            contestName={contest.contestName || contestName}
            events={standings.events}
            riders={contest.riders}
            mediaRows={mediaRows}
            seedGraphics={seedGraphics}
          />
        </>
      )}
    </section>
  );
}
