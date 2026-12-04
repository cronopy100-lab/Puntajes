"use client";

import type { ReactNode, RefObject } from "react";
import { BrandMark } from "@/components/BrandMark";
import { ASPECT_SIZE } from "@/lib/graphics";
import type { GraphicSettings, RankingRow } from "@/lib/types";
import { useMediaQuery } from "@/lib/use-media-query";

type CardRow = RankingRow & { draft?: string };

function pointsOf(row: CardRow): number {
  if (row.draft != null && row.draft.trim() !== "") {
    const n = Number(row.draft);
    if (Number.isFinite(n)) return n;
  }
  return row.points ?? 0;
}

function podiumMetal(place: number): string {
  if (place === 1) return "#e8c15a";
  if (place === 2) return "#cfd4dc";
  if (place === 3) return "#d08a4a";
  if (place === 4) return "#9aa7b8";
  if (place === 5) return "#8b7a66";
  return "#ffffff";
}

/** Orden visual clásico del podio 1–5: 4 · 2 · 1 · 3 · 5 */
const PODIUM_ORDER = [4, 2, 1, 3, 5] as const;

function RiderPhoto({ row, size }: { row: CardRow; size: number }) {
  if (row.photoData) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={row.photoData}
        alt=""
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          objectFit: "cover",
          borderRadius: "50%",
          border: "3px solid rgba(255,255,255,0.85)",
        }}
      />
    );
  }
  const initials = row.name
    .split(/[,\s]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        background: "rgba(255,255,255,0.08)",
        border: "3px solid rgba(255,255,255,0.25)",
        fontFamily: "var(--font-display), sans-serif",
        fontSize: size * 0.32,
        letterSpacing: "0.06em",
      }}
    >
      {initials || "#"}
    </div>
  );
}

function CardChrome({
  settings,
  children,
  kicker,
}: {
  settings: GraphicSettings;
  children: ReactNode;
  kicker: string;
}) {
  const size = ASPECT_SIZE[settings.aspect];
  return (
    <div
      style={{
        width: size.w,
        height: size.h,
        background: settings.background,
        color: settings.ink,
        position: "relative",
        overflow: "hidden",
        fontFamily: "var(--font-sans), sans-serif",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `linear-gradient(145deg, ${settings.accent}33 0%, transparent 42%), radial-gradient(900px 500px at 110% -10%, ${settings.accent}55, transparent 50%)`,
        }}
      />
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 18, background: settings.accent }} />
      <div style={{ position: "relative", height: "100%", display: "flex", flexDirection: "column", padding: "48px 56px 40px 64px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 24 }}>
          <div>
            <div
              style={{
                fontFamily: "var(--font-display), sans-serif",
                letterSpacing: "0.34em",
                fontSize: 18,
                textTransform: "uppercase",
                color: settings.accent,
              }}
            >
              CRONOPY Paraguay
            </div>
            <h2
              style={{
                fontFamily: "var(--font-display), sans-serif",
                fontSize: settings.aspect === "wide" ? 54 : 64,
                lineHeight: 0.9,
                textTransform: "uppercase",
                margin: "10px 0 0",
                maxWidth: 760,
              }}
            >
              {settings.title}
            </h2>
          </div>
          <div style={{ textAlign: "right", textTransform: "uppercase", letterSpacing: "0.12em", fontSize: 16, opacity: 0.9 }}>
            {kicker}
          </div>
        </div>
        <div
          style={{
            marginTop: 18,
            fontFamily: "var(--font-display), sans-serif",
            fontSize: 28,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: settings.accent,
          }}
        >
          {settings.roundName}
        </div>
        <div style={{ flex: 1, minHeight: 0, marginTop: 28 }}>{children}</div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, letterSpacing: "0.16em", textTransform: "uppercase", opacity: 0.55 }}>
          <span>Puntajes oficiales</span>
          <span>my.raceresult.com</span>
        </div>
      </div>
    </div>
  );
}

export function PodiumCard({
  settings,
  rows,
}: {
  settings: GraphicSettings;
  rows: CardRow[];
}) {
  const byPlace = new Map<number, CardRow>();
  for (const row of rows) {
    if (row.place != null && row.place >= 1 && row.place <= 5 && !byPlace.has(row.place)) {
      byPlace.set(row.place, row);
    }
  }
  const heights =
    settings.aspect === "wide"
      ? [150, 210, 260, 190, 140]
      : settings.aspect === "story"
        ? [220, 300, 380, 270, 200]
        : [200, 270, 340, 240, 180];
  const colWidth = settings.aspect === "wide" ? 300 : 188;
  const gap = settings.aspect === "wide" ? 18 : 10;
  const photoSize = (place: number) => (place === 1 ? 104 : place <= 3 ? 84 : 72);
  const nameSize = settings.aspect === "wide" ? 20 : 16;
  const placeSize = (place: number) => (place === 1 ? 86 : place <= 3 ? 64 : 52);
  const ptsSize = settings.aspect === "wide" ? 28 : 22;

  return (
    <CardChrome settings={settings} kicker="Podio 1–5">
      <div
        style={{
          height: "100%",
          display: "flex",
          alignItems: "end",
          justifyContent: "center",
          gap,
        }}
      >
        {PODIUM_ORDER.map((place, index) => {
          const row = byPlace.get(place);
          if (!row) {
            return <div key={place} style={{ width: colWidth }} />;
          }
          return (
            <div
              key={`${row.bib}-${place}`}
              style={{
                width: colWidth,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
              }}
            >
              <RiderPhoto row={row} size={photoSize(place)} />
              <BrandMark brandId={row.brandId} logoData={row.logoData} size={place === 1 ? 36 : 30} />
              <div
                style={{
                  fontFamily: "var(--font-display), sans-serif",
                  fontSize: nameSize,
                  textAlign: "center",
                  textTransform: "uppercase",
                  lineHeight: 1.05,
                  minHeight: settings.aspect === "wide" ? 44 : 40,
                  maxWidth: "100%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {row.name}
              </div>
              <div style={{ opacity: 0.7, fontSize: 12, letterSpacing: "0.12em" }}>
                #{row.number || row.bib}
              </div>
              <div
                style={{
                  width: "100%",
                  height: heights[index],
                  background: `${settings.accent}${place === 1 ? "cc" : place <= 3 ? "77" : "55"}`,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  clipPath: "polygon(8% 0, 92% 0, 100% 100%, 0 100%)",
                }}
              >
                <div
                  style={{
                    fontFamily: "var(--font-display), sans-serif",
                    fontSize: placeSize(place),
                    lineHeight: 0.8,
                    color: podiumMetal(place),
                  }}
                >
                  {place}
                </div>
                <div
                  style={{
                    fontFamily: "var(--font-display), sans-serif",
                    fontSize: ptsSize,
                    marginTop: 6,
                  }}
                >
                  {pointsOf(row)} pts
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </CardChrome>
  );
}

export function StandingsCard({
  settings,
  rows,
}: {
  settings: GraphicSettings;
  rows: CardRow[];
}) {
  const size = ASPECT_SIZE[settings.aspect];
  const max = settings.aspect === "story" ? 16 : settings.aspect === "wide" ? 8 : 12;
  const visible = rows.slice(0, max);
  return (
    <CardChrome settings={settings} kicker="Clasificación">
      <div style={{ display: "flex", flexDirection: "column", gap: 8, height: "100%" }}>
        {visible.map((row, index) => {
          const place = row.place ?? index + 1;
          return (
            <div
              key={`${row.bib}-${index}`}
              style={{
                display: "grid",
                gridTemplateColumns: "72px 64px 1fr 56px 90px",
                alignItems: "center",
                gap: 14,
                padding: "8px 14px",
                background: index % 2 === 0 ? "rgba(255,255,255,0.05)" : "transparent",
                borderLeft:
                  place <= 5 ? `4px solid ${podiumMetal(place)}` : `4px solid ${settings.accent}55`,
                minHeight: size.h > 1400 ? 86 : 64,
              }}
            >
              <div
                style={{
                  fontFamily: "var(--font-display), sans-serif",
                  fontSize: 36,
                  color: place <= 5 ? podiumMetal(place) : settings.ink,
                }}
              >
                {String(place).padStart(2, "0")}
              </div>
              <RiderPhoto row={row} size={52} />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-display), sans-serif",
                    fontSize: 24,
                    textTransform: "uppercase",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {row.name}
                </div>
                <div style={{ fontSize: 13, opacity: 0.65, letterSpacing: "0.08em" }}>
                  #{row.number || row.bib}
                  {row.city ? ` · ${row.city}` : ""}
                </div>
              </div>
              <BrandMark brandId={row.brandId} logoData={row.logoData} size={40} />
              <div style={{ textAlign: "right", fontFamily: "var(--font-display), sans-serif", fontSize: 28 }}>
                {pointsOf(row)}
              </div>
            </div>
          );
        })}
      </div>
    </CardChrome>
  );
}

export function GraphicStage({
  settings,
  rows,
  podiumRef,
  standingsRef,
}: {
  settings: GraphicSettings;
  rows: CardRow[];
  podiumRef: RefObject<HTMLDivElement | null>;
  standingsRef: RefObject<HTMLDivElement | null>;
}) {
  const size = ASPECT_SIZE[settings.aspect];
  const wide = useMediaQuery("(min-width: 1024px)");
  const maxPreview = wide ? 720 : 320;
  const scale = Math.min(1, maxPreview / size.w);
  return (
    <div className={`flex flex-wrap ${wide ? "gap-5" : "gap-4"}`}>
      {(settings.layout === "podium" || settings.layout === "both") && (
        <div style={{ width: size.w * scale, height: size.h * scale, overflow: "hidden" }}>
          <div ref={podiumRef} style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
            <PodiumCard settings={settings} rows={rows} />
          </div>
        </div>
      )}
      {(settings.layout === "standings" || settings.layout === "both") && (
        <div style={{ width: size.w * scale, height: size.h * scale, overflow: "hidden" }}>
          <div ref={standingsRef} style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
            <StandingsCard settings={settings} rows={rows} />
          </div>
        </div>
      )}
    </div>
  );
}
