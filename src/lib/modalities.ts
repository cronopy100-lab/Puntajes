import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { assertEventId, parseEventRef } from "./event-id";
import {
  isModality,
  type Modality,
  type ModalityBlock,
  type ModalityBlockEvent,
} from "./modality-constants";

export {
  MODALITIES,
  displayBlockTitle,
  isModality,
  type Modality,
  type ModalityBlock,
  type ModalityBlockEvent,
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

type BlockEventRow = {
  block_id: string;
  event_id: string;
  label: string | null;
  sort_order: number | string;
  created_at: string | Date;
};

function toIso(value: string | Date): string {
  if (value instanceof Date) return value.toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

function mapBlockEvent(row: BlockEventRow): ModalityBlockEvent {
  return {
    blockId: row.block_id,
    eventId: row.event_id,
    label: row.label,
    sortOrder: Number(row.sort_order) || 0,
    createdAt: toIso(row.created_at),
  };
}

function mapBlock(row: BlockRow, events: ModalityBlockEvent[] = []): ModalityBlock {
  return {
    id: row.id,
    modality: row.modality as Modality,
    label: row.label,
    eventId: row.event_id,
    sortOrder: Number(row.sort_order) || 0,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    events,
  };
}

async function loadEventsForBlocks(blockIds: string[]): Promise<Map<string, ModalityBlockEvent[]>> {
  const map = new Map<string, ModalityBlockEvent[]>();
  for (const id of blockIds) map.set(id, []);
  if (blockIds.length === 0) return map;
  const placeholders = blockIds.map((_, index) => `$${index + 1}`).join(", ");
  const rows = await sql<BlockEventRow>(
    `select block_id, event_id, label, sort_order, created_at
     from modality_block_events
     where block_id in (${placeholders})
     order by sort_order asc, created_at asc`,
    blockIds,
  );
  for (const row of rows) {
    const list = map.get(row.block_id) ?? [];
    list.push(mapBlockEvent(row));
    map.set(row.block_id, list);
  }
  return map;
}

export async function listBlockEvents(blockId: string): Promise<ModalityBlockEvent[]> {
  const rows = await sql<BlockEventRow>(
    `select block_id, event_id, label, sort_order, created_at
     from modality_block_events
     where block_id = $1
     order by sort_order asc, created_at asc`,
    [blockId],
  );
  return rows.map(mapBlockEvent);
}

export async function listModalityBlocks(): Promise<ModalityBlock[]> {
  const rows = await sql<BlockRow>(
    `select id, modality, label, event_id, sort_order, created_at, updated_at
     from modality_blocks
     order by sort_order asc, created_at asc`,
  );
  const events = await loadEventsForBlocks(rows.map((row) => row.id));
  return rows.map((row) => mapBlock(row, events.get(row.id) ?? []));
}

export async function getModalityBlock(id: string): Promise<ModalityBlock | null> {
  const rows = await sql<BlockRow>(
    `select id, modality, label, event_id, sort_order, created_at, updated_at
     from modality_blocks where id = $1`,
    [id],
  );
  if (!rows[0]) return null;
  const events = await listBlockEvents(id);
  return mapBlock(rows[0], events);
}

async function ensureBlockEvent(
  blockId: string,
  eventId: string,
  label?: string | null,
): Promise<void> {
  const existing = await sql<{ event_id: string }>(
    "select event_id from modality_block_events where block_id = $1 and event_id = $2",
    [blockId, eventId],
  );
  if (existing[0]) {
    if (label !== undefined) {
      await sql(
        `update modality_block_events
         set label = $3
         where block_id = $1 and event_id = $2`,
        [blockId, eventId, label?.trim() ? label.trim().slice(0, 80) : null],
      );
    }
    return;
  }
  const orderRows = await sql<{ max_order: number | string | null }>(
    "select coalesce(max(sort_order), 0) as max_order from modality_block_events where block_id = $1",
    [blockId],
  );
  const sortOrder = Number(orderRows[0]?.max_order ?? 0) + 1;
  await sql(
    `insert into modality_block_events (block_id, event_id, label, sort_order, created_at)
     values ($1, $2, $3, $4, now())
     on conflict (block_id, event_id) do nothing`,
    [blockId, eventId, label?.trim() ? label.trim().slice(0, 80) : null, sortOrder],
  );
}

export async function addEventToBlock(input: {
  blockId: string;
  eventRef: string;
  label?: string | null;
  setCurrent?: boolean;
}): Promise<ModalityBlock> {
  const current = await getModalityBlock(input.blockId);
  if (!current) throw new Error("Bloque no encontrado.");
  const eventId = parseEventRef(input.eventRef);
  if (!eventId) {
    throw new Error("Pegá una URL my.raceresult.com/…/ o el ID numérico del evento.");
  }
  assertEventId(eventId);
  await ensureBlockEvent(input.blockId, eventId, input.label);
  if (input.setCurrent !== false) {
    await sql(
      `update modality_blocks set event_id = $2, updated_at = now() where id = $1`,
      [input.blockId, eventId],
    );
  }
  const updated = await getModalityBlock(input.blockId);
  if (!updated) throw new Error("No se pudo actualizar el bloque.");
  return updated;
}

export async function removeEventFromBlock(blockId: string, eventId: string): Promise<ModalityBlock> {
  const current = await getModalityBlock(blockId);
  if (!current) throw new Error("Bloque no encontrado.");
  const events = current.events ?? [];
  if (events.length <= 1) {
    throw new Error("El bloque necesita al menos una fecha.");
  }
  assertEventId(eventId);
  await sql("delete from modality_block_events where block_id = $1 and event_id = $2", [
    blockId,
    eventId,
  ]);
  if (current.eventId === eventId) {
    const remaining = events.filter((item) => item.eventId !== eventId);
    const next = remaining[remaining.length - 1]?.eventId ?? remaining[0]?.eventId;
    if (next) {
      await sql(`update modality_blocks set event_id = $2, updated_at = now() where id = $1`, [
        blockId,
        next,
      ]);
    }
  } else {
    await sql(`update modality_blocks set updated_at = now() where id = $1`, [blockId]);
  }
  const updated = await getModalityBlock(blockId);
  if (!updated) throw new Error("No se pudo actualizar el bloque.");
  return updated;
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
  await ensureBlockEvent(id, eventId, null);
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
    await ensureBlockEvent(id, eventId, null);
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
  await sql("delete from modality_block_events where block_id = $1", [id]);
  await sql("delete from modality_blocks where id = $1", [id]);
}
