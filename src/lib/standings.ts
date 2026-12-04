import { sql } from "./db";
import { listBlockEvents, getModalityBlock } from "./modalities";
import { contestKey, riderKey } from "./scoring";
import { getEventSettings, getRanking, DEFAULT_CHAMPIONSHIP_ID } from "./scores";
import type { ModalityBlockEvent } from "./modality-constants";
import type { BlockStandings, ContestStandings, StandingEventColumn } from "./types";

export type {
  BlockStandings,
  ContestStandings,
  StandingEventColumn,
  StandingRider,
} from "./types";

type OverlayScoreRow = {
  event_id: string;
  contest_id: string;
  contest_key: string | null;
  bib: string;
  display_name: string | null;
  points: string | number | null;
};

type EventMeta = {
  eventId: string;
  eventName: string;
  roundNumber: number | null;
  label: string | null;
  sortOrder: number;
};

function eventColumnLabel(meta: EventMeta, index: number): string {
  if (meta.label?.trim()) return meta.label.trim();
  if (meta.roundNumber != null) return `Fecha ${meta.roundNumber}`;
  const fromName = meta.eventName.match(/(\d+)\s*[ºoªa]?\s*fecha/i);
  if (fromName) return `Fecha ${fromName[1]}`;
  if (meta.eventName.trim()) return meta.eventName.trim().slice(0, 28);
  return `Fecha ${index + 1}`;
}

function normalizeContestName(value: string, fallback: string): string {
  const trimmed = value.trim();
  return trimmed || fallback;
}

async function loadOverlayScores(eventIds: string[]): Promise<OverlayScoreRow[]> {
  if (eventIds.length === 0) return [];
  const placeholders = eventIds.map((_, index) => `$${index + 1}`).join(", ");
  return sql<OverlayScoreRow>(
    `select event_id, contest_id, contest_key, bib, display_name, points
     from score_overlay
     where event_id in (${placeholders})
       and points is not null`,
    eventIds,
  );
}

type AccRider = {
  name: string;
  total: number;
  byEvent: Record<string, number>;
};

type AccContest = {
  contestName: string;
  riders: Map<string, AccRider>;
};

function addPoints(
  contests: Map<string, AccContest>,
  contestName: string,
  name: string,
  eventId: string,
  points: number,
) {
  const key = contestKey(contestName);
  if (!key || !Number.isFinite(points)) return;
  const rider = riderKey(name);
  if (!rider) return;

  let contest = contests.get(key);
  if (!contest) {
    contest = { contestName: normalizeContestName(contestName, key), riders: new Map() };
    contests.set(key, contest);
  } else if (contestName.trim().length > contest.contestName.length) {
    contest.contestName = normalizeContestName(contestName, key);
  }

  let entry = contest.riders.get(rider);
  if (!entry) {
    entry = { name: name.trim() || rider, total: 0, byEvent: {} };
    contest.riders.set(rider, entry);
  } else if (name.trim() && name.trim().length >= entry.name.length) {
    entry.name = name.trim();
  }

  const previous = entry.byEvent[eventId] ?? 0;
  entry.byEvent[eventId] = previous + points;
  entry.total += points;
}

async function enrichFromLiveRankings(
  contests: Map<string, AccContest>,
  blockEvents: ModalityBlockEvent[],
  blockId: string,
  eventsNeedingLive: Set<string>,
) {
  for (const blockEvent of blockEvents) {
    if (!eventsNeedingLive.has(blockEvent.eventId)) continue;
    try {
      const ranking = await getRanking(blockEvent.eventId, undefined, blockId);
      for (const contest of ranking.contests) {
        const body =
          contest.id === ranking.contestId
            ? ranking
            : await getRanking(blockEvent.eventId, contest.id, blockId);
        for (const row of body.rows) {
          if (row.points == null || !Number.isFinite(row.points)) continue;
          addPoints(contests, contest.name, row.name, blockEvent.eventId, Number(row.points));
        }
      }
    } catch {
      /* sin red o sin evento: se usan solo overlays */
    }
  }
}

export async function getBlockStandings(
  blockId: string,
  contestFilter?: string | null,
): Promise<BlockStandings> {
  const block = await getModalityBlock(blockId);
  if (!block) throw new Error("Bloque no encontrado.");
  if (blockId === DEFAULT_CHAMPIONSHIP_ID) {
    throw new Error("Elegí un bloque de modalidad para ver el acumulado.");
  }

  const blockEvents = (block.events?.length ? block.events : await listBlockEvents(blockId)).slice();
  const eventIds = blockEvents.map((item) => item.eventId);
  const overlayRows = await loadOverlayScores(eventIds);

  const metas: EventMeta[] = [];
  for (const item of blockEvents) {
    const settings = await getEventSettings(item.eventId);
    metas.push({
      eventId: item.eventId,
      eventName: settings?.event_name || "",
      roundNumber: settings?.round_number ?? null,
      label: item.label,
      sortOrder: item.sortOrder,
    });
  }
  metas.sort((a, b) => {
    const ra = a.roundNumber ?? 999;
    const rb = b.roundNumber ?? 999;
    if (ra !== rb) return ra - rb;
    return a.sortOrder - b.sortOrder;
  });

  const contests = new Map<string, AccContest>();
  const contestIdNames = new Map<string, string>();
  const eventsWithNamedOverlay = new Set<string>();
  for (const row of overlayRows) {
    if (row.display_name?.trim()) eventsWithNamedOverlay.add(row.event_id);
  }

  const eventsNeedingLive = new Set(
    eventIds.filter((eventId) => !eventsWithNamedOverlay.has(eventId)),
  );

  // Resolver nombres de categoría vía rankings solo si el overlay no trae contest_key.
  const missingContestKeys = overlayRows.some(
    (row) => row.display_name?.trim() && !row.contest_key?.trim(),
  );
  if (missingContestKeys) {
    for (const item of blockEvents) {
      if (!eventsWithNamedOverlay.has(item.eventId)) continue;
      try {
        const ranking = await getRanking(item.eventId, undefined, blockId);
        for (const contest of ranking.contests) {
          contestIdNames.set(`${item.eventId}:${contest.id}`, contest.name);
        }
      } catch {
        /* ignore */
      }
    }
  }

  for (const row of overlayRows) {
    const points = row.points == null ? NaN : Number(row.points);
    if (!Number.isFinite(points)) continue;
    if (!row.display_name?.trim()) continue;
    const name = row.display_name.trim();
    const resolvedContest =
      (row.contest_key && row.contest_key.trim()) ||
      contestIdNames.get(`${row.event_id}:${row.contest_id}`) ||
      row.contest_id;
    addPoints(contests, resolvedContest, name, row.event_id, points);
  }

  if (eventsNeedingLive.size > 0) {
    await enrichFromLiveRankings(contests, blockEvents, blockId, eventsNeedingLive);
  }

  const filterKey = contestFilter?.trim() ? contestKey(contestFilter) : "";

  const eventColumns: StandingEventColumn[] = metas.map((meta, index) => ({
    eventId: meta.eventId,
    label: eventColumnLabel(meta, index),
    roundNumber: meta.roundNumber,
  }));

  const contestList: ContestStandings[] = [...contests.entries()]
    .filter(([key]) => !filterKey || key === filterKey)
    .map(([key, value]) => {
      const riders = [...value.riders.entries()]
        .map(([rider, entry]) => ({
          place: 0,
          riderKey: rider,
          name: entry.name,
          total: entry.total,
          byEvent: Object.fromEntries(
            eventColumns.map((column) => [column.eventId, entry.byEvent[column.eventId] ?? null]),
          ),
        }))
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "es"));
      riders.forEach((rider, index) => {
        rider.place = index + 1;
      });
      return {
        contestKey: key,
        contestName: value.contestName,
        riders,
      };
    })
    .sort((a, b) => a.contestName.localeCompare(b.contestName, "es"));

  return {
    blockId: block.id,
    modality: block.modality,
    title: block.label?.trim() || block.modality,
    events: eventColumns,
    contests: contestList,
  };
}
