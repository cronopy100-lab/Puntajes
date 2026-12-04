import type { GraphicAspect, GraphicLayout, GraphicSettings } from "./types";

export const DEFAULT_GRAPHICS: GraphicSettings = {
  title: "Nacional de Velocross",
  roundName: "Fecha",
  accent: "#e10600",
  background: "#0b0d12",
  ink: "#f4f1ea",
  layout: "both",
  aspect: "post",
};

export const ASPECT_SIZE: Record<GraphicAspect, { w: number; h: number }> = {
  story: { w: 1080, h: 1920 },
  post: { w: 1080, h: 1350 },
  wide: { w: 1920, h: 1080 },
};

const HEX = /^#([0-9a-fA-F]{6})$/;

export function sanitizeHex(value: string, fallback: string): string {
  return HEX.test(value.trim()) ? value.trim().toLowerCase() : fallback;
}

export function sanitizeLayout(value: unknown): GraphicLayout {
  return value === "podium" || value === "standings" || value === "both" ? value : "both";
}

export function sanitizeAspect(value: unknown): GraphicAspect {
  return value === "story" || value === "post" || value === "wide" ? value : "post";
}

export function clipText(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function defaultGraphics(eventName: string, contestName: string, roundNumber: number | null): GraphicSettings {
  const parts = eventName.split(" - ").map((part) => part.trim()).filter(Boolean);
  const fecha = parts.find((part) => /fecha/i.test(part)) || (roundNumber ? `${roundNumber}ª FECHA` : "FECHA");
  const title = parts.find((part) => /velocross|nacional|campeonato/i.test(part)) || parts[1] || eventName;
  const place = parts.find((part) => !/fecha|velocross|nacional/i.test(part)) || "";
  const roundName = [fecha.replace("º", "ª"), contestName, place].filter(Boolean).join(" · ");
  return {
    ...DEFAULT_GRAPHICS,
    title: title || DEFAULT_GRAPHICS.title,
    roundName: roundName || DEFAULT_GRAPHICS.roundName,
  };
}

export function normalizeGraphics(raw: Partial<GraphicSettings> | null | undefined, fallback: GraphicSettings): GraphicSettings {
  return {
    title: clipText(raw?.title ?? fallback.title, 80) || fallback.title,
    roundName: clipText(raw?.roundName ?? fallback.roundName, 80) || fallback.roundName,
    accent: sanitizeHex(raw?.accent ?? fallback.accent, fallback.accent),
    background: sanitizeHex(raw?.background ?? fallback.background, fallback.background),
    ink: sanitizeHex(raw?.ink ?? fallback.ink, fallback.ink),
    layout: sanitizeLayout(raw?.layout ?? fallback.layout),
    aspect: sanitizeAspect(raw?.aspect ?? fallback.aspect),
  };
}

export function isImageDataUrl(value: string): boolean {
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/.test(value) && value.length <= 350_000;
}
