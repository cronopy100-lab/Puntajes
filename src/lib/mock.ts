import type { Contest, RankingRow } from "./types";

export const SAMPLE_EVENT_NAME = "8º FECHA - NACIONAL DE VELOCROSS 2026 - CORONEL OVIEDO";

export const SAMPLE_CONTESTS: Contest[] = [
  { id: "1", name: "EXPERIENCE" },
  { id: "12", name: "DAMAS" },
  { id: "21", name: "VX 1" },
];

function row(
  place: number,
  bib: string,
  name: string,
  number: string,
  bike: string,
  city: string,
  club: string,
  laps: string,
  time: string,
  gap: string,
  bestLap: string,
): RankingRow {
  return {
    bib,
    participantId: bib,
    place,
    placeLabel: `${place}.`,
    name,
    number,
    bike,
    city,
    club,
    laps,
    time,
    gap,
    bestLap,
    points: null,
    pointsSource: "none",
    isNew: false,
    blockedByNewRule: false,
    photoData: null,
    brandId: null,
    logoData: null,
  };
}

export const SAMPLE_ROWS: Record<string, RankingRow[]> = {
  "1": [
    row(1, "4", "WALTER, NUÑEZ", "47", "HONDA", "CAAGUAZU", "", "9", "11:38.37", "--", "01:12,82"),
    row(2, "2", "BABY ISASI, ESPINOLA", "775", "HONDA", "CURUGUATY", "", "9", "11:42.71", "+04.34", "01:14,82"),
    row(3, "6", "TONY, VERA", "3", "HONDA", "ASUNCION", "GSCS SRL DEL GRUPO SAN ANTONIO", "9", "12:06.64", "+28.27", "01:16,37"),
  ],
  "12": [
    row(1, "182", "DANNA, EGOVIA", "12", "YAMAHA", "ASUNCION", "", "6", "10:12.04", "--", "01:38,10"),
    row(2, "190", "LUCIA, BENITEZ", "21", "KTM", "CDE", "", "6", "10:28.11", "+16.07", "01:40,22"),
  ],
  "21": [
    row(1, "432", "SUYAN, MOCELLIN", "4", "HONDA", "ASUNCION", "", "8", "10:01.55", "--", "01:11,40"),
    row(2, "440", "MARCOS, GIMENEZ", "9", "YAMAHA", "LUQUE", "", "8", "10:09.02", "+07.47", "01:12,90"),
  ],
};
