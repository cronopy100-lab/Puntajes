import type { StandingEventColumn, StandingRider } from "./types";

function downloadBlob(filename: string, blob: Blob) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(href);
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

export async function downloadChampionshipReportPdf(options: {
  title: string;
  modality: string;
  contestName: string;
  events: StandingEventColumn[];
  riders: StandingRider[];
}): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const landscape = options.events.length > 4;
  const pdf = new jsPDF({
    orientation: landscape ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = 36;
  const marginTop = 40;
  const usableW = pageW - marginX * 2;

  const title = options.title.trim() || "Campeonato";
  const contest = options.contestName.trim() || "Categoría";
  const subtitle = [options.modality.trim(), contest, "Clasificación del campeonato"]
    .filter(Boolean)
    .join(" · ");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.setTextColor(26, 18, 6);
  pdf.text(title, marginX, marginTop);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(90, 78, 62);
  pdf.text(subtitle, marginX, marginTop + 18);
  pdf.setFontSize(9);
  pdf.text("CRONOPY Paraguay · Puntajes oficiales (Race Result solo lectura)", marginX, marginTop + 34);

  const headers = ["Pos", "Piloto", ...options.events.map((event) => event.label), "Total"];
  const posW = 36;
  const totalW = 48;
  const remaining = Math.max(120, usableW - posW - totalW);
  const nameW = Math.min(180, remaining * 0.38);
  const eventW =
    options.events.length > 0
      ? (remaining - nameW) / options.events.length
      : remaining - nameW;
  const widths = [posW, nameW, ...options.events.map(() => eventW), totalW];

  const rowH = 18;
  const headerH = 22;
  let y = marginTop + 52;

  const drawHeader = () => {
    pdf.setFillColor(225, 6, 0);
    pdf.rect(marginX, y, usableW, headerH, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(255, 255, 255);
    let x = marginX;
    headers.forEach((header, index) => {
      const align = index === 1 ? "left" : index === 0 ? "center" : "right";
      const pad = index === 1 ? 6 : 4;
      const textX =
        align === "left" ? x + pad : align === "center" ? x + widths[index] / 2 : x + widths[index] - pad;
      pdf.text(String(header).slice(0, 18), textX, y + 14, { align });
      x += widths[index];
    });
    y += headerH;
  };

  drawHeader();

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);

  for (let index = 0; index < options.riders.length; index += 1) {
    const rider = options.riders[index];
    if (y + rowH > pageH - 36) {
      pdf.addPage();
      y = marginTop;
      drawHeader();
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
    }

    if (index % 2 === 0) {
      pdf.setFillColor(246, 242, 235);
      pdf.rect(marginX, y, usableW, rowH, "F");
    }

    const cells = [
      String(rider.place).padStart(2, "0"),
      rider.name,
      ...options.events.map((event) => {
        const value = rider.byEvent[event.eventId];
        return value == null ? "—" : String(value);
      }),
      String(rider.total),
    ];

    pdf.setTextColor(26, 18, 6);
    let x = marginX;
    cells.forEach((cell, cellIndex) => {
      const align = cellIndex === 1 ? "left" : cellIndex === 0 ? "center" : "right";
      const pad = cellIndex === 1 ? 6 : 4;
      const textX =
        align === "left"
          ? x + pad
          : align === "center"
            ? x + widths[cellIndex] / 2
            : x + widths[cellIndex] - pad;
      const maxChars = Math.max(4, Math.floor(widths[cellIndex] / 5.2));
      pdf.text(String(cell).slice(0, maxChars), textX, y + 12, { align });
      x += widths[cellIndex];
    });
    y += rowH;
  }

  pdf.setFontSize(8);
  pdf.setTextColor(120, 110, 98);
  pdf.text(
    `Generado ${new Date().toLocaleString("es-PY", { timeZone: "America/Asuncion" })} (America/Asunción)`,
    marginX,
    pageH - 18,
  );

  const filename = `campeonato-${slugify(title)}-${slugify(contest)}.pdf`;
  downloadBlob(filename, pdf.output("blob"));
}

export function standingsToGraphicRows(
  riders: StandingRider[],
  mediaByKey?: Map<string, { photoData?: string | null; brandId?: string | null; logoData?: string | null; number?: string }>,
) {
  return riders.map((rider) => {
    const media = mediaByKey?.get(rider.riderKey);
    return {
      bib: rider.riderKey.slice(0, 8) || String(rider.place),
      participantId: rider.riderKey,
      place: rider.place,
      placeLabel: String(rider.place),
      name: rider.name,
      number: media?.number || "",
      bike: "",
      city: "",
      club: "",
      laps: "",
      time: "",
      gap: "",
      bestLap: "",
      points: rider.total,
      pointsSource: "overlay" as const,
      isNew: false,
      blockedByNewRule: false,
      photoData: media?.photoData ?? null,
      brandId: media?.brandId ?? null,
      logoData: media?.logoData ?? null,
      draft: String(rider.total),
    };
  });
}
