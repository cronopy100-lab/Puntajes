/** Escala fija de puntajes CRONOPY / Race Result. */
export const PLACE_POINTS: Readonly<Record<number, number>> = {
  1: 25,
  2: 22,
  3: 20,
  4: 18,
  5: 16,
  6: 15,
};

export const SCALE_LEGEND =
  "P1=25 · P2=22 · P3=20 · P4=18 · P5=16 · P6=15 · desde el 7.º, −1 por puesto hasta 0";

export function pointsForPlace(place: number): number {
  if (!Number.isFinite(place) || place < 1) return 0;
  const n = Math.trunc(place);
  if (n in PLACE_POINTS) return PLACE_POINTS[n];
  return Math.max(0, 21 - n);
}

export function parsePlace(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.trunc(value);
  }
  if (typeof value === "string") {
    const match = value.trim().match(/^(\d+)/);
    if (match) {
      const n = Number(match[1]);
      return n > 0 ? n : null;
    }
  }
  return null;
}

export function riderKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

export function contestKey(name: string, fallbackId = ""): string {
  return riderKey(name) || fallbackId;
}

export function parseRoundFromEventName(name: string): number | null {
  const match = name.match(/(\d+)\s*[ºoªa]?\s*fecha/i);
  if (!match) return null;
  const n = Number(match[1]);
  return n >= 1 && n <= 40 ? n : null;
}

/** Pilotos nuevos solo suman en las primeras N-4 fechas. */
export function newRiderLastScoringRound(roundCount: number): number {
  return Math.max(0, Math.trunc(roundCount) - 4);
}

export function newRiderBlocked(
  roundCount: number | null | undefined,
  roundNumber: number | null | undefined,
): boolean {
  if (roundCount == null || roundNumber == null) return false;
  if (roundCount < 1 || roundNumber < 1) return false;
  return roundNumber > newRiderLastScoringRound(roundCount);
}

export function assignedPoints(
  place: number,
  isNew: boolean,
  roundCount: number | null | undefined,
  roundNumber: number | null | undefined,
): number {
  if (isNew && newRiderBlocked(roundCount, roundNumber)) return 0;
  return pointsForPlace(place);
}

export function newRiderRuleLegend(roundCount: number | null | undefined): string {
  if (roundCount == null || roundCount < 1) {
    return "Pilotos nuevos: definí cuántas fechas tiene el campeonato. Suman solo en las primeras N−4 (ej. 10 fechas → hasta la 6.ª; desde la 7.ª, 0).";
  }
  const last = newRiderLastScoringRound(roundCount);
  return `Pilotos nuevos: con ${roundCount} fechas, solo suman hasta la ${last}.ª (desde la ${last + 1}.ª, 0).`;
}
