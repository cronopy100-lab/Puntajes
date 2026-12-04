import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { assertEventId, parseEventRef } from "./event-id";
import { isModality, type Modality, type ModalityBlock } from "./modality-constants";

export {
  MODALITIES,
  displayBlockTitle,
  isModality,
  type Modality,
  type ModalityBlock,
} from "./modality-constants";

type BlockRow = {
  id: string;
  modality: string;
  label: string | null;
  event_id: string;
  sort_order: number | string;
  created_at: string | Date;
  updated_at: string | Date;
};

function toIso(value: string | Date): string {
  if (value instanceof Date) return value.toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

function mapBlock(row: BlockRow): ModalityBlock {
  return {
    id: row.id,
    modality: row.modality as Modality,
    label: row.label,
    eventId: row.event_id,
    sortOrder: Number(row.sort_order) || 0,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function listModalityBlocks(): Promise<ModalityBlock[]> {
  const rows = await sql<BlockRow>(
    `select id, modality, label, event_id, sort_order, created_at, updated_at
     from modality_blocks
     order by sort_order asc, created_at asc`,
  );
  return rows.map(mapBlock);
}

export async function getModalityBlock(id: string): Promise<ModalityBlock | null> {
  const rows = await sql<BlockRow>(
    `select id, modality, label, event_id, sort_order, created_at, updated_at
     from modality_blocks where id = $1`,
    [id],
  );
  return rows[0] ? mapBlock(rows[0]) : null;
}

export async function createModalityBlock(input: {
  modality: string;
  eventRef: string;
  label?: string | null;
}): Promise<ModalityBlock> {
  if (!isModality(input.modality)) {
    throw new Error("Modalidad inválida.");
  }
  const eventId = parseEventRef(input.eventRef);
  if (!eventId) {
    throw new Error("Pegá una URL my.raceresult.com/…/ o el ID numérico del evento.");
  }
  assertEventId(eventId);
  const label = input.label?.trim() ? input.label.trim().slice(0, 120) : null;
  const id = randomUUID().replace(/-/g, "").slice(0, 24);
  const orderRows = await sql<{ max_order: number | string | null }>(
    "select coalesce(max(sort_order), 0) as max_order from modality_blocks",
  );
  const sortOrder = Number(orderRows[0]?.max_order ?? 0) + 1;
  await sql(
    `insert into modality_blocks (id, modality, label, event_id, sort_order, created_at, updated_at)
     values ($1, $2, $3, $4, $5, now(), now())`,
    [id, input.modality, label, eventId, sortOrder],
  );
  await sql(
    `insert into championship_settings (id, round_count, updated_at)
     values ($1, null, now())
     on conflict (id) do nothing`,
    [id],
  );
  const created = await getModalityBlock(id);
  if (!created) throw new Error("No se pudo crear el bloque.");
  return created;
}

export async function updateModalityBlock(
  id: string,
  input: { eventRef?: string; label?: string | null; modality?: string },
): Promise<ModalityBlock> {
  const current = await getModalityBlock(id);
  if (!current) throw new Error("Bloque no encontrado.");

  let modality = current.modality;
  if (input.modality !== undefined) {
    if (!isModality(input.modality)) throw new Error("Modalidad inválida.");
    modality = input.modality;
  }

  let eventId = current.eventId;
  if (input.eventRef !== undefined) {
    const parsed = parseEventRef(input.eventRef);
    if (!parsed) {
      throw new Error("Pegá una URL my.raceresult.com/…/ o el ID numérico del evento.");
    }
    eventId = assertEventId(parsed);
  }

  const label =
    input.label === undefined
      ? current.label
      : input.label?.trim()
        ? input.label.trim().slice(0, 120)
        : null;

  await sql(
    `update modality_blocks
     set modality = $2, label = $3, event_id = $4, updated_at = now()
     where id = $1`,
    [id, modality, label, eventId],
  );
  const updated = await getModalityBlock(id);
  if (!updated) throw new Error("No se pudo actualizar el bloque.");
  return updated;
}

export async function deleteModalityBlock(id: string): Promise<void> {
  const current = await getModalityBlock(id);
  if (!current) throw new Error("Bloque no encontrado.");
  await sql("delete from modality_blocks where id = $1", [id]);
}
