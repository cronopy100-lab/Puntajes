export type Brand = {
  id: string;
  name: string;
  color: string;
  ink: string;
};

/** Badges originales (colores de marca, no logotipos oficiales). */
export const BRANDS: Brand[] = [
  { id: "honda", name: "Honda", color: "#e40521", ink: "#fff" },
  { id: "yamaha", name: "Yamaha", color: "#003399", ink: "#fff" },
  { id: "ktm", name: "KTM", color: "#ff6600", ink: "#111" },
  { id: "kawasaki", name: "Kawasaki", color: "#00a651", ink: "#111" },
  { id: "suzuki", name: "Suzuki", color: "#e9b200", ink: "#111" },
  { id: "husqvarna", name: "Husqvarna", color: "#273746", ink: "#f5e642" },
  { id: "gasgas", name: "GasGas", color: "#c41230", ink: "#fff" },
  { id: "beta", name: "Beta", color: "#b10e1e", ink: "#fff" },
  { id: "sherco", name: "Sherco", color: "#1d4e89", ink: "#fff" },
  { id: "tm", name: "TM", color: "#c8102e", ink: "#fff" },
  { id: "cfmoto", name: "CFMOTO", color: "#1a1a1a", ink: "#f3c517" },
  { id: "otro", name: "Otro", color: "#5c5c5c", ink: "#fff" },
];

export function brandById(id: string | null | undefined): Brand {
  return BRANDS.find((item) => item.id === id) ?? BRANDS[BRANDS.length - 1];
}

export function guessBrandId(bike: string): string {
  const text = bike.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  for (const brand of BRANDS) {
    if (brand.id === "otro") continue;
    if (text.includes(brand.id) || text.includes(brand.name.toLowerCase())) return brand.id;
  }
  return "otro";
}
