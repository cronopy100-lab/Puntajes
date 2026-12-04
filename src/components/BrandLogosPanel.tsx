"use client";

import { BrandMark } from "@/components/BrandMark";
import { BRANDS } from "@/lib/brands";

type Props = {
  logos: Record<string, string>;
  usedBrandIds: string[];
  busy?: boolean;
  canEdit?: boolean;
  onUpload: (brandId: string) => Promise<void>;
};

export function BrandLogosPanel({ logos, usedBrandIds, busy, canEdit = true, onUpload }: Props) {
  const used = new Set(usedBrandIds.filter(Boolean));
  const ordered = [
    ...BRANDS.filter((brand) => used.has(brand.id)),
    ...BRANDS.filter((brand) => !used.has(brand.id)),
  ];

  return (
    <section className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 sm:p-5">
      <div>
        <h2 className="font-display text-xl uppercase tracking-wide text-[var(--ink)] sm:text-2xl">
          Logos de marca
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
          {canEdit
            ? "Cargá el logotipo una sola vez por marca de moto. Queda en esta app (no en Race Result) y reaparece solo en podio y gráficos MXGP según la marca de cada piloto."
            : "Logos de marca usados en podio y gráficos MXGP (solo lectura)."}
        </p>
      </div>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {ordered.map((brand) => {
          const logoData = logos[brand.id] || null;
          const inUse = used.has(brand.id);
          return (
            <li
              key={brand.id}
              className="flex items-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5"
            >
              <BrandMark brandId={brand.id} logoData={logoData} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-[var(--ink)]">{brand.name}</div>
                <div className="text-xs text-[var(--muted)]">
                  {logoData ? "Logo guardado" : "Sin logo"}
                  {inUse ? " · en esta carrera" : ""}
                </div>
              </div>
              {canEdit ? (
                <button
                  type="button"
                  disabled={busy}
                  className="shrink-0 text-sm text-[var(--accent)] underline-offset-2 hover:underline disabled:opacity-50"
                  onClick={() => void onUpload(brand.id)}
                >
                  {logoData ? "Reemplazar" : "Subir logo"}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
