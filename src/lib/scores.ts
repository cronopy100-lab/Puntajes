import { sql } from "./db";
import { eventPageUrl } from "./event-id";
import {
  contestKey,
  newRiderBlocked,
  newRiderLastScoringRound,
  parseRoundFromEventName,
  riderKey,
} from "./scoring";
import {
  detectPointsField,
  hasApiKey,
  loadPublishedEvent,
  readPointsFromEventApi,
  writePoints,
} from "./raceresult";
import { guessBrandId } from "./brands";
import { defaultGraphics, isImageDataUrl, normalizeGraphics } from "./graphics";
import type {
  ChampionshipRule,
  GraphicSettings,
  RankingResponse,
  RankingRow,
  SaveResult,
  WriteMode,
} from "./types";

export const DEFAULT_CHAMPIONSHIP_ID = "default";

function normalizeChampionshipId(value?: string | null): string {
  const id = (value || "").trim();
  if (!id) return DEFAULT_CHAMPIONSHIP_ID;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
    throw new Error("Bloque de campeonato inválido.");
  }
  return id;
}

type OverlayRow = {
  bib: string;
  participant_id: string | null;
  points: string | number | null;
  write_status: string;
};

type SettingRow = {
  points_field: string | null;
  event_name: string | null;
  round_number: number | null;
};

type ChampRow = { round_count: number | null };
type NewRiderRow = { rider_key: string; is_new: boolean };
type MediaRow = {
  rider_key: string;
  photo_data: string | null;
  brand_id: string | null;
  logo_data: string | null;
};
type GraphicRow = {
  title: string | null;
  round_name: string | null;
  accent: string | null;
  background: string | null;
  ink: string | null;
  layout: string | null;
  aspect: string | null;
};

export async function getEventSettings(eventId: string): Promise<SettingRow | null> {
  const rows = await sql<SettingRow>(
    "select points_field, event_name, round_number from event_settings where event_id = $1",
    [eventId],
  );
  return rows[0] ?? null;
}

export async function saveEventSettings(
  eventId: string,
  eventName: string,
  pointsField: string | null,
  roundNumber?: number | null,
) {
  await sql(
    `insert into event_settings (event_id, event_name, points_field, round_number, updated_at)
     values ($1, $2, $3, $4, now())
     on conflict (event_id) do update set
       event_name = excluded.event_name,
       points_field = coalesce(excluded.points_field, event_settings.points_field),
       round_number = coalesce(excluded.round_number, event_settings.round_number),
       updated_at = now()`,
    [eventId, eventName, pointsField, roundNumber ?? null],
  );
}

async function getRoundCount(championshipId = DEFAULT_CHAMPIONSHIP_ID): Promise<number | null> {
  const id = normalizeChampionshipId(championshipId);
  const rows = await sql<ChampRow>("select round_count from championship_settings where id = $1", [id]);
  const value = rows[0]?.round_count;
  return value == null ? null : Number(value);
}

export async function setChampionshipRoundCount(
  roundCount: number | null,
  championshipId = DEFAULT_CHAMPIONSHIP_ID,
) {
  const id = normalizeChampionshipId(championshipId);
  await sql(
    `insert into championship_settings (id, round_count, updated_at)
     values ($1, $2, now())
     on conflict (id) do update set round_count = excluded.round_count, updated_at = now()`,
    [id, roundCount],
  );
}

export async function setEventRoundNumber(eventId: string, roundNumber: number | null, eventName?: string) {
  await sql(
    `insert into event_settings (event_id, event_name, round_number, updated_at)
     values ($1, $2, $3, now())
     on conflict (event_id) do update set
       round_number = excluded.round_number,
       event_name = coalesce(nullif(excluded.event_name, ''), event_settings.event_name),
       updated_at = now()`,
    [eventId, eventName || eventId, roundNumber],
  );
}

async function loadNewRiders(
  contestName: string,
  contestId: string,
  championshipId = DEFAULT_CHAMPIONSHIP_ID,
): Promise<Set<string>> {
  const champ = normalizeChampionshipId(championshipId);
  const key = contestKey(contestName, contestId);
  const rows = await sql<NewRiderRow>(
    "select rider_key, is_new from new_riders where championship_id = $1 and contest_key = $2 and is_new = true",
    [champ, key],
  );
  return new Set(rows.map((row) => row.rider_key));
}

export async function setRiderNew(options: {
  contestName: string;
  contestId: string;
  name: string;
  isNew: boolean;
  championshipId?: string;
}) {
  const champ = normalizeChampionshipId(options.championshipId);
  const key = contestKey(options.contestName, options.contestId);
  const rider = riderKey(options.name);
  if (!rider) return;
  await sql(
    `insert into new_riders (championship_id, contest_key, rider_key, display_name, is_new, updated_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (championship_id, contest_key, rider_key) do update set
       display_name = excluded.display_name,
       is_new = excluded.is_new,
       updated_at = now()`,
    [champ, key, rider, options.name, options.isNew],
  );
}

function championshipRule(
  roundCount: number | null,
  storedRound: number | null,
  eventName: string,
): ChampionshipRule & { inferredRound: boolean } {
  const inferred = parseRoundFromEventName(eventName);
  const roundNumber = storedRound ?? inferred;
  const blocked = newRiderBlocked(roundCount, roundNumber);
  return {
    roundCount,
    roundNumber,
    lastScoringRound: roundCount == null ? null : newRiderLastScoringRound(roundCount),
    newRidersBlocked: blocked,
    inferredRound: storedRound == null && inferred != null,
  };
}

export async function loadOverlay(eventId: string, contestId: string): Promise<Map<string, number>> {
  const rows = await sql<OverlayRow>(
    "select bib, participant_id, points, write_status from score_overlay where event_id = $1 and contest_id = $2",
    [eventId, contestId],
  );
  const map = new Map<string, number>();
  for (const row of rows) {
    const value = row.points == null ? NaN : Number(row.points);
    if (row.bib && Number.isFinite(value)) map.set(row.bib, value);
  }
  return map;
}

function mergePoints(
  rows: RankingRow[],
  fromApi: Map<string, number>,
  overlay: Map<string, number>,
  nuevos: Set<string>,
  media: Map<string, MediaRow>,
  rule: ChampionshipRule,
): RankingRow[] {
  return rows.map((row) => {
    const key = riderKey(row.name);
    const isNew = nuevos.has(key);
    const blockedByNewRule = isNew && rule.newRidersBlocked;
    const asset = media.get(key);
    let points: number | null = null;
    let pointsSource: RankingRow["pointsSource"] = "none";
    if (fromApi.has(row.bib)) {
      points = fromApi.get(row.bib) ?? null;
      pointsSource = "raceresult";
    } else if (overlay.has(row.bib)) {
      points = overlay.get(row.bib) ?? null;
      pointsSource = "overlay";
    }
    return {
      ...row,
      points,
      pointsSource,
      isNew,
      blockedByNewRule,
      photoData: asset?.photo_data ?? null,
      brandId: asset?.brand_id || guessBrandId(row.bike),
      logoData: asset?.logo_data ?? null,
    };
  });
}

async function loadMedia(
  contestName: string,
  contestId: string,
  championshipId = DEFAULT_CHAMPIONSHIP_ID,
): Promise<Map<string, MediaRow>> {
  const champ = normalizeChampionshipId(championshipId);
  const key = contestKey(contestName, contestId);
  const rows = await sql<MediaRow>(
    "select rider_key, photo_data, brand_id, logo_data from rider_media where championship_id = $1 and contest_key = $2",
    [champ, key],
  );
  return new Map(rows.map((row) => [row.rider_key, row]));
}

async function loadGraphics(eventId: string, fallback: GraphicSettings): Promise<GraphicSettings> {
  const rows = await sql<GraphicRow>(
    "select title, round_name, accent, background, ink, layout, aspect from graphic_settings where event_id = $1",
    [eventId],
  );
  const row = rows[0];
  if (!row) return fallback;
  return normalizeGraphics(
    {
      title: row.title ?? undefined,
      roundName: row.round_name ?? undefined,
      accent: row.accent ?? undefined,
      background: row.background ?? undefined,
      ink: row.ink ?? undefined,
      layout: row.layout as GraphicSettings["layout"],
      aspect: row.aspect as GraphicSettings["aspect"],
    },
    fallback,
  );
}

export async function saveGraphics(eventId: string, settings: GraphicSettings) {
  const next = normalizeGraphics(settings, settings);
  await sql(
    `insert into graphic_settings (event_id, title, round_name, accent, background, ink, layout, aspect, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, now())
     on conflict (event_id) do update set
       title = excluded.title,
       round_name = excluded.round_name,
       accent = excluded.accent,
       background = excluded.background,
       ink = excluded.ink,
       layout = excluded.layout,
       aspect = excluded.aspect,
       updated_at = now()`,
    [eventId, next.title, next.roundName, next.accent, next.background, next.ink, next.layout, next.aspect],
  );
  return next;
}

export async function saveRiderMedia(options: {
  contestId: string;
  contestName: string;
  name: string;
  photoData?: string | null;
  brandId?: string | null;
  logoData?: string | null;
  championshipId?: string;
}) {
  const champ = normalizeChampionshipId(options.championshipId);
  const rider = riderKey(options.name);
  if (!rider) throw new Error("Nombre de piloto inválido.");
  if (!/^\d{1,8}$/.test(options.contestId)) throw new Error("Carrera inválida.");
  const key = contestKey(options.contestName, options.contestId);
  const photo = options.photoData;
  const logo = options.logoData;
  if (photo && !isImageDataUrl(photo)) throw new Error("La foto debe ser JPG, PNG o WebP liviana.");
  if (logo && !isImageDataUrl(logo)) throw new Error("El logo debe ser JPG, PNG o WebP liviano.");
  const brand = (options.brandId || "").slice(0, 32) || null;
  await sql(
    `insert into rider_media (championship_id, contest_key, rider_key, photo_data, brand_id, logo_data, updated_at)
     values ($1, $2, $3, $4, $5, $6, now())
     on conflict (championship_id, contest_key, rider_key) do update set
       photo_data = coalesce(excluded.photo_data, rider_media.photo_data),
       brand_id = coalesce(excluded.brand_id, rider_media.brand_id),
       logo_data = coalesce(excluded.logo_data, rider_media.logo_data),
       updated_at = now()`,
    [champ, key, rider, photo ?? null, brand, logo ?? null],
  );
}

export async function getRanking(
  eventId: string,
  contestId?: string,
  championshipId?: string,
): Promise<RankingResponse> {
  const champ = normalizeChampionshipId(championshipId);
  const loaded = await loadPublishedEvent(eventId);
  const settings = await getEventSettings(eventId);
  const preferred = settings?.points_field ?? null;
  const pointsField = hasApiKey() ? await detectPointsField(eventId, preferred) : preferred;
  const roundCount = await getRoundCount(champ);
  const rule = championshipRule(roundCount, settings?.round_number ?? null, loaded.eventName);
  if (loaded.eventName) {
    await saveEventSettings(eventId, loaded.eventName, pointsField, rule.inferredRound ? rule.roundNumber : undefined);
  }

  const contests = loaded.contests;
  const chosen =
    (contestId && contests.some((c) => c.id === contestId) && contestId) ||
    contests[0]?.id ||
    "1";
  const contestName = contests.find((c) => c.id === chosen)?.name || chosen;
  const liveRows = loaded.rowsByContest[chosen] ?? [];
  const fromApi = pointsField ? await readPointsFromEventApi(eventId, pointsField) : new Map<string, number>();
  const overlay = await loadOverlay(eventId, chosen);
  const nuevos = await loadNewRiders(contestName, chosen, champ);
  const media = await loadMedia(contestName, chosen, champ);
  const rows = mergePoints(liveRows, fromApi, overlay, nuevos, media, rule);
  const graphics = await loadGraphics(
    eventId,
    defaultGraphics(loaded.eventName, contestName, rule.roundNumber),
  );

  let writeMode: WriteMode = "overlay";
  if (loaded.sample && !hasApiKey()) writeMode = "sample";
  else if (hasApiKey()) writeMode = "raceresult";

  return {
    eventId,
    eventName: loaded.eventName,
    eventUrl: eventPageUrl(eventId),
    server: loaded.server,
    contests,
    listName: loaded.listName,
    eventOver: loaded.eventOver,
    lastSync: new Date().toISOString(),
    rankingLive: loaded.rankingLive,
    sample: loaded.sample,
    writeMode,
    pointsField,
    apiConfigured: hasApiKey(),
    error: loaded.error,
    contestId: chosen,
    rows,
    overlayCount: overlay.size,
    championship: rule,
    graphics,
    blockId: champ === DEFAULT_CHAMPIONSHIP_ID ? null : champ,
  };
}

export async function saveChampionship(options: {
  eventId: string;
  eventName?: string;
  roundCount?: number | null;
  roundNumber?: number | null;
  contestId?: string;
  contestName?: string;
  championshipId?: string;
  nuevos?: Array<{ name: string; isNew: boolean }>;
}) {
  const champ = normalizeChampionshipId(options.championshipId);
  if (options.roundCount !== undefined) {
    const n = options.roundCount;
    if (n != null && (!Number.isInteger(n) || n < 1 || n > 40)) {
      throw new Error("La cantidad de fechas debe ser un entero entre 1 y 40.");
    }
    await setChampionshipRoundCount(n, champ);
  }
  if (options.roundNumber !== undefined) {
    const n = options.roundNumber;
    if (n != null && (!Number.isInteger(n) || n < 1 || n > 40)) {
      throw new Error("El número de fecha debe ser un entero entre 1 y 40.");
    }
    await setEventRoundNumber(options.eventId, n, options.eventName);
  }
  if (options.nuevos && options.contestId) {
    if (!/^\d{1,8}$/.test(options.contestId)) {
      throw new Error("Carrera inválida.");
    }
    for (const rider of options.nuevos.slice(0, 2000)) {
      await setRiderNew({
        contestId: options.contestId,
        contestName: options.contestName || options.contestId,
        name: rider.name,
        isNew: rider.isNew,
        championshipId: champ,
      });
    }
  }
}

export async function saveScores(options: {
  eventId: string;
  contestId: string;
  contestName?: string;
  field?: string | null;
  roundCount?: number | null;
  roundNumber?: number | null;
  championshipId?: string;
  rows: Array<{ bib: string; participantId?: string; name?: string; points: number | null; isNew?: boolean }>;
}): Promise<SaveResult> {
  const champ = normalizeChampionshipId(options.championshipId);
  const contestId = options.contestId.trim();
  if (!/^\d{1,8}$/.test(contestId)) {
    return {
      ok: false,
      writeMode: "overlay",
      pointsField: null,
      saved: 0,
      message: "",
      error: "Carrera inválida.",
      lastSync: new Date().toISOString(),
    };
  }

  if (options.roundCount !== undefined || options.roundNumber !== undefined) {
    await saveChampionship({
      eventId: options.eventId,
      roundCount: options.roundCount,
      roundNumber: options.roundNumber,
      championshipId: champ,
    });
  }

  const settings = await getEventSettings(options.eventId);
  const roundCount = options.roundCount !== undefined ? options.roundCount : await getRoundCount(champ);
  const roundNumber = options.roundNumber !== undefined ? options.roundNumber : settings?.round_number ?? null;
  const contestName = options.contestName || contestId;
  const nuevos = await loadNewRiders(contestName, contestId, champ);

  if (options.rows.some((row) => row.isNew !== undefined)) {
    for (const row of options.rows.slice(0, 2000)) {
      if (!row.name || row.isNew === undefined) continue;
      await setRiderNew({
        contestId,
        contestName,
        name: row.name,
        isNew: row.isNew,
        championshipId: champ,
      });
      if (row.isNew) nuevos.add(riderKey(row.name));
      else nuevos.delete(riderKey(row.name));
    }
  }

  const pointsField = await detectPointsField(
    options.eventId,
    options.field?.trim() || settings?.points_field || "Puntaje",
  );
  const valid = options.rows
    .filter((row) => /^\d{1,8}$/.test(row.bib) && row.points != null && Number.isFinite(row.points))
    .slice(0, 2000)
    .map((row) => {
      const isNew = row.isNew ?? nuevos.has(riderKey(row.name || ""));
      const blocked = isNew && newRiderBlocked(roundCount, roundNumber);
      return {
        bib: row.bib,
        participantId: row.participantId ?? null,
        points: blocked ? 0 : Number(row.points),
      };
    });

  let writeMode: WriteMode = "overlay";
  let writeError: string | null = null;
  if (hasApiKey() && pointsField) {
    const written = await writePoints({
      eventId: options.eventId,
      field: pointsField,
      rows: valid,
    });
    if (written.ok) writeMode = "raceresult";
    else writeError = written.error;
  } else if (!hasApiKey()) {
    writeError = "Sin RACERESULT_API_KEY: se guarda una capa local. La clasificación sigue saliendo de Race Result.";
  }

  const key = contestKey(contestName, contestId);
  const nameByBib = new Map(
    options.rows
      .filter((row) => row.bib && row.name?.trim())
      .map((row) => [row.bib, row.name!.trim()] as const),
  );
  for (const row of valid) {
    const displayName = nameByBib.get(row.bib) ?? null;
    await sql(
      `insert into score_overlay (
         event_id, contest_id, bib, participant_id, points, write_status,
         display_name, contest_key, updated_at
       )
       values ($1, $2, $3, $4, $5, $6, $7, $8, now())
       on conflict (event_id, contest_id, bib) do update set
         participant_id = excluded.participant_id,
         points = excluded.points,
         write_status = excluded.write_status,
         display_name = coalesce(excluded.display_name, score_overlay.display_name),
         contest_key = coalesce(excluded.contest_key, score_overlay.contest_key),
         updated_at = now()`,
      [
        options.eventId,
        contestId,
        row.bib,
        row.participantId,
        row.points,
        writeMode,
        displayName,
        key,
      ],
    );
  }
  await saveEventSettings(options.eventId, settings?.event_name || options.eventId, pointsField);

  const blockedCount = options.rows.filter((row) => {
    const isNew = row.isNew ?? nuevos.has(riderKey(row.name || ""));
    return isNew && newRiderBlocked(roundCount, roundNumber);
  }).length;
  const saved = valid.length;
  let message =
    writeMode === "raceresult"
      ? `Se escribieron ${saved} puntajes en Race Result (campo ${pointsField}).`
      : `Se guardaron ${saved} puntajes en la capa local.${writeError ? ` ${writeError}` : ""}`;
  if (blockedCount > 0) {
    const last = roundCount == null ? 0 : newRiderLastScoringRound(roundCount);
    message += ` ${blockedCount} piloto(s) nuevo(s) en 0: solo suman hasta la ${last}.ª fecha.`;
  }

  return {
    ok: true,
    writeMode,
    pointsField,
    saved,
    message,
    error: writeMode === "raceresult" ? null : writeError,
    lastSync: new Date().toISOString(),
  };
}

