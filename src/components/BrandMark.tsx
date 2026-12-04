import { brandById } from "@/lib/brands";

type Props = {
  brandId?: string | null;
  logoData?: string | null;
  size?: number;
  showName?: boolean;
};

export function BrandMark({ brandId, logoData, size = 36, showName = false }: Props) {
  const brand = brandById(brandId);
  if (logoData) {
    return (
      <span className="inline-flex items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoData}
          alt={brand.name}
          width={size}
          height={size}
          className="rounded-sm object-contain"
          style={{ width: size, height: size, background: "#fff" }}
        />
        {showName ? <span>{brand.name}</span> : null}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="8" fill={brand.color} />
        <polygon points="8,52 32,12 56,52" fill={brand.ink} opacity="0.92" />
        <rect x="22" y="34" width="20" height="6" fill={brand.color} />
      </svg>
      {showName ? (
        <span className="font-display uppercase tracking-wide" style={{ fontSize: size * 0.42 }}>
          {brand.name}
        </span>
      ) : null}
    </span>
  );
}
