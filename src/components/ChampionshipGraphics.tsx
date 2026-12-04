"use client";

import { useMemo, useRef, useState } from "react";
import { GraphicStage } from "@/components/MxgpCards";
import { standingsToGraphicRows } from "@/lib/championship-report";
import { ASPECT_SIZE, DEFAULT_GRAPHICS } from "@/lib/graphics";
import { riderKey } from "@/lib/scoring";
import type { GraphicSettings, RankingRow, StandingEventColumn, StandingRider } from "@/lib/types";

type MediaRow = Pick<RankingRow, "name" | "number" | "photoData" | "brandId" | "logoData">;

async function capture(node: HTMLElement, w: number, h: number): Promise<string> {
  const { toPng } = await import("html-to-image");
  return toPng(node, {
    width: w,
    height: h,
    pixelRatio: 2,
    cacheBust: true,
    style: {
      transform: "none",
      width: `${w}px`,
      height: `${h}px`,
    },
  });
}

function download(filename: string, href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.click();
}

async function pngToPdf(images: string[], w: number, h: number): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const landscape = w > h;
  const pdf = new jsPDF({
    orientation: landscape ? "landscape" : "portrait",
    unit: "px",
    format: [w, h],
    compress: true,
  });
  images.forEach((image, index) => {
    if (index > 0) pdf.addPage([w, h], landscape ? "landscape" : "portrait");
    pdf.addImage(image, "PNG", 0, 0, w, h);
  });
  return pdf.output("blob");
}

export function ChampionshipGraphics({
  title,
  contestName,
  events,
  riders,
  mediaRows,
  seedGraphics,
}: {
  title: string;
  contestName: string;
  events: StandingEventColumn[];
  riders: StandingRider[];
  mediaRows?: MediaRow[];
  seedGraphics?: GraphicSettings | null;
}) {
  const podiumRef = useRef<HTMLDivElement>(null);
  const standingsRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [graphics, setGraphics] = useState<GraphicSettings>(() => ({
    ...(seedGraphics ?? DEFAULT_GRAPHICS),
    title: title || seedGraphics?.title || DEFAULT_GRAPHICS.title,
    roundName: `Campeonato · ${contestName || "Categoría"} · ${events.length} fecha${events.length === 1 ? "" : "s"}`,
    layout: seedGraphics?.layout ?? "both",
  }));

  const rows = useMemo(() => {
    const mediaByKey = new Map<
      string,
      { photoData?: string | null; brandId?: string | null; logoData?: string | null; number?: string }
    >();
    for (const row of mediaRows ?? []) {
      const key = riderKey(row.name);
      if (!key) continue;
      mediaByKey.set(key, {
        photoData: row.photoData,
        brandId: row.brandId,
        logoData: row.logoData,
        number: row.number,
      });
    }
    return standingsToGraphicRows(riders, mediaByKey);
  }, [riders, mediaRows]);

  const size = ASPECT_SIZE[graphics.aspect];
  const slug = `campeonato-${contestName}`.replace(/\s+/g, "-").toLowerCase();
  const caption = `${graphics.title}\n${graphics.roundName}\n${contestName}\nPuntajes CRONOPY Paraguay`;

  async function collectImages(): Promise<string[]> {
    const images: string[] = [];
    if ((graphics.layout === "podium" || graphics.layout === "both") && podiumRef.current) {
      images.push(await capture(podiumRef.current, size.w, size.h));
    }
    if ((graphics.layout === "standings" || graphics.layout === "both") && standingsRef.current) {
      images.push(await capture(standingsRef.current, size.w, size.h));
    }
    if (images.length === 0) throw new Error("No hay tarjeta de campeonato para exportar.");
    return images;
  }

  async function exportPng() {
    setBusy(true);
    setMessage(null);
    try {
      const images = await collectImages();
      images.forEach((image, index) => download(`campeonato-${slug}-${index + 1}.png`, image));
      setMessage("PNG del campeonato descargado.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo exportar PNG");
    } finally {
      setBusy(false);
    }
  }

  async function exportPdf() {
    setBusy(true);
    setMessage(null);
    try {
      const images = await collectImages();
      const blob = await pngToPdf(images, size.w, size.h);
      download(`campeonato-${slug}-mxgp.pdf`, URL.createObjectURL(blob));
      setMessage("PDF gráfico del campeonato listo.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo exportar PDF");
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    setBusy(true);
    setMessage(null);
    try {
      const images = await collectImages();
      const files = await Promise.all(
        images.map(async (image, index) => {
          const res = await fetch(image);
          const blob = await res.blob();
          return new File([blob], `campeonato-${slug}-${index + 1}.png`, { type: "image/png" });
        }),
      );
      const payload = { files, title: graphics.title, text: caption };
      if (typeof navigator.share === "function" && navigator.canShare?.(payload)) {
        await navigator.share(payload);
        setMessage("Compartido.");
        return;
      }
      if (typeof navigator.share === "function") {
        await navigator.share({ title: graphics.title, text: caption });
        setMessage("Texto copiado al diálogo de compartir. Descargá PNG o PDF para la imagen.");
        return;
      }
      await navigator.clipboard.writeText(caption);
      files.forEach((file, index) => download(file.name, images[index]));
      setMessage("Este navegador no comparte archivos. Se copió el texto y se descargaron las imágenes.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setMessage(null);
        return;
      }
      setMessage(error instanceof Error ? error.message : "No se pudo compartir");
    } finally {
      setBusy(false);
    }
  }

  if (riders.length === 0) return null;

  return (
    <section className="mt-6 rounded-xl border border-[var(--line)] bg-[var(--bg)]/40 p-4 lg:mt-8 lg:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <h3 className="font-display text-xl uppercase tracking-wide lg:text-2xl">
            Gráficos MXGP del campeonato
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--muted)] lg:text-base">
            Podio 1–5 y clasificación con el acumulado de todas las fechas. Los gráficos de cada fecha
            siguen disponibles más abajo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void exportPng()}
            disabled={busy}
            className="rounded-lg border border-[var(--line)] px-3.5 py-2.5 text-sm hover:border-[var(--accent)] disabled:opacity-40 lg:text-base"
          >
            PNG
          </button>
          <button
            type="button"
            onClick={() => void exportPdf()}
            disabled={busy}
            className="rounded-lg border border-[var(--line)] px-3.5 py-2.5 text-sm hover:border-[var(--accent)] disabled:opacity-40 lg:text-base"
          >
            PDF gráfico
          </button>
          <button
            type="button"
            onClick={() => void share()}
            disabled={busy}
            className="rounded-lg bg-[var(--accent)] px-3.5 py-2.5 font-display text-sm uppercase tracking-wider text-[#1a1206] disabled:opacity-40 lg:text-base"
          >
            Compartir
          </button>
        </div>
      </div>

      <div className="space-y-4 lg:grid lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <label className="text-sm lg:text-base">
            <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              Título
            </span>
            <input
              value={graphics.title}
              onChange={(event) => setGraphics({ ...graphics, title: event.target.value })}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
            />
          </label>
          <label className="text-sm lg:text-base">
            <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              Subtítulo
            </span>
            <input
              value={graphics.roundName}
              onChange={(event) => setGraphics({ ...graphics, roundName: event.target.value })}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
            />
          </label>
          <label className="text-sm lg:text-base">
            <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              Tarjeta
            </span>
            <select
              value={graphics.layout}
              onChange={(event) =>
                setGraphics({
                  ...graphics,
                  layout: event.target.value as GraphicSettings["layout"],
                })
              }
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
            >
              <option value="both">Podio y clasificación</option>
              <option value="podium">Solo podio</option>
              <option value="standings">Solo clasificación</option>
            </select>
          </label>
          <label className="text-sm lg:text-base">
            <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              Formato
            </span>
            <select
              value={graphics.aspect}
              onChange={(event) =>
                setGraphics({
                  ...graphics,
                  aspect: event.target.value as GraphicSettings["aspect"],
                })
              }
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--panel)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
            >
              <option value="post">Post 4:5</option>
              <option value="story">Historia 9:16</option>
              <option value="wide">Banner 16:9</option>
            </select>
          </label>
          {message && <p className="text-sm text-[var(--muted)] sm:col-span-2 lg:col-span-1">{message}</p>}
          {busy && (
            <p className="text-sm text-[var(--accent)] sm:col-span-2 lg:col-span-1">
              Generando gráfica del campeonato…
            </p>
          )}
        </div>
        <div className="min-w-0 overflow-x-auto pb-2">
          <GraphicStage
            settings={graphics}
            rows={rows}
            podiumRef={podiumRef}
            standingsRef={standingsRef}
          />
        </div>
      </div>
    </section>
  );
}
