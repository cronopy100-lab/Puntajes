"use client";

import { useRef, useState } from "react";
import { GraphicStage } from "@/components/MxgpCards";
import { ASPECT_SIZE } from "@/lib/graphics";
import type { GraphicSettings, RankingRow } from "@/lib/types";

type Row = RankingRow & { draft: string };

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

export function GraphicsPanel({
  eventId,
  contestName,
  rows,
  graphics,
  onChange,
}: {
  eventId: string;
  contestName: string;
  rows: Row[];
  graphics: GraphicSettings;
  onChange: (next: GraphicSettings) => void;
}) {
  const podiumRef = useRef<HTMLDivElement>(null);
  const standingsRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const size = ASPECT_SIZE[graphics.aspect];
  const slug = `${eventId}-${contestName}`.replace(/\s+/g, "-").toLowerCase();
  const caption = `${graphics.title}\n${graphics.roundName}\n${contestName}\nPuntajes CRONOPY Paraguay`;

  async function collectImages(): Promise<string[]> {
    const images: string[] = [];
    if ((graphics.layout === "podium" || graphics.layout === "both") && podiumRef.current) {
      images.push(await capture(podiumRef.current, size.w, size.h));
    }
    if ((graphics.layout === "standings" || graphics.layout === "both") && standingsRef.current) {
      images.push(await capture(standingsRef.current, size.w, size.h));
    }
    if (images.length === 0) throw new Error("No hay tarjeta para exportar.");
    return images;
  }

  async function saveDesign() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/events/${eventId}/graphics`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(graphics),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "No se pudo guardar el diseño");
      setMessage("Diseño guardado.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Error al guardar el diseño");
    } finally {
      setBusy(false);
    }
  }

  async function exportPng() {
    setBusy(true);
    setMessage(null);
    try {
      const images = await collectImages();
      images.forEach((image, index) => download(`puntajes-${slug}-${index + 1}.png`, image));
      setMessage("PNG descargado.");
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
      download(`puntajes-${slug}.pdf`, URL.createObjectURL(blob));
      setMessage("PDF listo para descargar.");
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
          return new File([blob], `puntajes-${slug}-${index + 1}.png`, { type: "image/png" });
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

  const fields = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 lg:gap-4 xl:grid-cols-2">
      <label className="text-sm lg:text-base">
        <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">Título</span>
        <input
          value={graphics.title}
          onChange={(event) => onChange({ ...graphics, title: event.target.value })}
          className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
        />
      </label>
      <label className="text-sm lg:text-base">
        <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">Fecha / ronda</span>
        <input
          value={graphics.roundName}
          onChange={(event) => onChange({ ...graphics, roundName: event.target.value })}
          className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
        />
      </label>
      <label className="text-sm lg:text-base">
        <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">Tarjeta</span>
        <select
          value={graphics.layout}
          onChange={(event) => onChange({ ...graphics, layout: event.target.value as GraphicSettings["layout"] })}
          className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
        >
          <option value="both">Podio y clasificación</option>
          <option value="podium">Solo podio</option>
          <option value="standings">Solo clasificación</option>
        </select>
      </label>
      <label className="text-sm lg:text-base">
        <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">Formato</span>
        <select
          value={graphics.aspect}
          onChange={(event) => onChange({ ...graphics, aspect: event.target.value as GraphicSettings["aspect"] })}
          className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--accent)] lg:text-base"
        >
          <option value="post">Post 4:5</option>
          <option value="story">Historia 9:16</option>
          <option value="wide">Banner 16:9</option>
        </select>
      </label>
      <label className="text-sm lg:text-base">
        <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">Acento</span>
        <input
          type="color"
          value={graphics.accent}
          onChange={(event) => onChange({ ...graphics, accent: event.target.value })}
          className="h-11 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)]"
        />
      </label>
      <label className="text-sm lg:text-base">
        <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">Fondo</span>
        <input
          type="color"
          value={graphics.background}
          onChange={(event) => onChange({ ...graphics, background: event.target.value })}
          className="h-11 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)]"
        />
      </label>
      <label className="text-sm sm:col-span-2 lg:col-span-1 lg:text-base xl:col-span-2">
        <span className="mb-1.5 block text-xs uppercase tracking-[0.16em] text-[var(--muted)]">Texto</span>
        <input
          type="color"
          value={graphics.ink}
          onChange={(event) => onChange({ ...graphics, ink: event.target.value })}
          className="h-11 w-full rounded-lg border border-[var(--line)] bg-[var(--bg)]"
        />
      </label>
    </div>
  );

  const actions = (
    <div className="flex flex-wrap gap-2 lg:gap-3">
      <button type="button" onClick={() => void saveDesign()} disabled={busy} className="rounded-lg border border-[var(--line)] px-3.5 py-2.5 text-sm hover:border-[var(--accent)] lg:text-base">
        Guardar diseño
      </button>
      <button type="button" onClick={() => void exportPng()} disabled={busy} className="rounded-lg border border-[var(--line)] px-3.5 py-2.5 text-sm hover:border-[var(--accent)] lg:text-base">
        PNG
      </button>
      <button type="button" onClick={() => void exportPdf()} disabled={busy} className="rounded-lg border border-[var(--line)] px-3.5 py-2.5 text-sm hover:border-[var(--accent)] lg:text-base">
        PDF
      </button>
      <button type="button" onClick={() => void share()} disabled={busy} className="rounded-lg bg-[var(--accent)] px-3.5 py-2.5 font-display text-sm uppercase tracking-wider text-[#1a1206] lg:text-base">
        Compartir
      </button>
    </div>
  );

  return (
    <section className="mt-8 rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 lg:mt-10 lg:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between lg:mb-6 lg:gap-4">
        <div>
          <h3 className="font-display text-2xl uppercase tracking-wide lg:text-3xl">
            Gráficos MXGP de esta fecha
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--muted)] lg:text-base">
            Podio 1–5 y clasificación de la fecha cargada, para PDF o redes. El acumulado del
            campeonato tiene su propio gráfico arriba. Colores, título y fecha se editan acá.
          </p>
        </div>
        {actions}
      </div>

      <div className="space-y-4 lg:grid lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)] lg:items-start lg:gap-6 xl:gap-8">
        <div className="space-y-4">
          {fields}
          {message && <p className="text-sm text-[var(--muted)] lg:text-base">{message}</p>}
          {busy && <p className="text-sm text-[var(--accent)] lg:text-base">Generando gráfica…</p>}
        </div>
        <div className="min-w-0 overflow-x-auto pb-2">
          <GraphicStage settings={graphics} rows={rows} podiumRef={podiumRef} standingsRef={standingsRef} />
        </div>
      </div>
    </section>
  );
}
