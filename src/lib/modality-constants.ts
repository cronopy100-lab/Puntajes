export const MODALITIES = [
  "MOTOCROSS",
  "VELOCROSS",
  "ENDURO",
  "HARD ENDURO",
  "ATV CROSS",
  "REGIONALES DE VELOCROSS",
] as const;

export type Modality = (typeof MODALITIES)[number];

export type ModalityBlockEvent = {
  blockId: string;
  eventId: string;
  label: string | null;
  sortOrder: number;
  createdAt: string;
};

export type ModalityBlock = {
  id: string;
  modality: Modality;
  label: string | null;
  eventId: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  events?: ModalityBlockEvent[];
};

export function isModality(value: string): value is Modality {
  return (MODALITIES as readonly string[]).includes(value);
}

export function displayBlockTitle(block: Pick<ModalityBlock, "modality" | "label">): string {
  const custom = block.label?.trim();
  return custom || block.modality;
}
