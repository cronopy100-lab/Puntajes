import { assertEventId } from "./event-id";
import { SAMPLE_CONTESTS, SAMPLE_EVENT_NAME, SAMPLE_ROWS } from "./mock";
import { contestKey } from "./scoring";
import type { Contest, RankingRow } from "./types";

const FETCH_MS = 18_000;
const POINT_FIELD_RE = /punt|point|score|pts|puntos/i;

type PublishList = {
  Name?: string;
  Mode?: string;
  Contest?: string;
  Live?: number;
  Format?: string;
  ID?: string;
};

type PublishConfig = {
  key: string;
  contests: Record<string, string>;
  eventname: string;
  server?: string;
  EventOver?: boolean;
  Tab?: {
    Label?: string;
    URLName?: string;
    Type?: string;
    Config?: { Lists?: PublishList[] };
  };
  TabConfig?: { Lists?: PublishList[] };
};

/** Siempre Resultados — nunca la pestaña Live / En vivo. */
const RESULTS_PAGE = "results";

type ListPayload = {
  DataFields?: string[];
  data?: Record<string, unknown[]> | unknown[];
  list?: { ListName?: string };
  groupFilters?: Array<{ Values?: string[] }>;
};

export type LoadedEvent = {
  eventId: string;
  eventName: string;
  server: string;
  contests: Contest[];
  listName: string;
  eventOver: boolean;
  sample: boolean;
  rankingLive: boolean;
  rowsByContest: Record<string, RankingRow[]>;
  error: string | null;
};

type Token = {
  access_token?: string;
  token_type?: string;
};

let webToken: Token | null = null;

function apiKey(): string {
  return process.env.RACERESULT_API_KEY?.trim() ?? "";
}

export function hasApiKey(): boolean {
  return apiKey().length > 0;
}

function rrHost(server: string | undefined): string {
  const host = (server || "my.raceresult.com")
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .toLowerCase();
  if (!/(^|\.)raceresult\.com$/.test(host)) return "my.raceresult.com";
  return host;
}

async function getJson(url: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(FETCH_MS),
    headers: {
      accept: "application/json",
      "user-agent": "cronopy-puntajes/1.0",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!response.ok) {
    const err =
      body && typeof body === "object" && "error" in body
        ? String((body as { error: unknown }).error)
        : `HTTP ${response.status}`;
    throw new Error(err);
  }
  return body;
}

function isLiveyListName(name: string): boolean {
  return /\b(live|en\s*vivo|clasificaci[oó]n|timing)\b/i.test(name);
}

function isResultsListName(name: string): boolean {
  return /\b(resultados?|competencia|manga|final|carrera|oficial)\b/i.test(name);
}

/**
 * Elige una lista de la pestaña Resultados.
 * Prioriza nombres de competencia/manga/resultados y evita clasificaciones live
 * cuando hay alternativa en la misma pestaña.
 */
function pickListName(config: PublishConfig): string {
  const lists = (config.Tab?.Config?.Lists ?? config.TabConfig?.Lists ?? []).filter(
    (item) => Boolean(item.Name),
  );
  const unlocked = lists.filter((item) => !item.Mode);
  const pool = unlocked.length > 0 ? unlocked : lists;
  if (pool.length === 0) return "";

  const ranked = [...pool].sort((a, b) => {
    const nameA = a.Name || "";
    const nameB = b.Name || "";
    const score = (name: string) =>
      (isResultsListName(name) ? 0 : 2) + (isLiveyListName(name) ? 3 : 0);
    const diff = score(nameA) - score(nameB);
    if (diff !== 0) return diff;
    return nameA.localeCompare(nameB, "es");
  });
  return ranked[0]?.Name || "";
}

function contestsFromConfig(config: PublishConfig): Contest[] {
  return Object.entries(config.contests || {})
    .map(([id, name]) => ({ id: String(id), name: String(name) }))
    .sort((a, b) => Number(a.id) - Number(b.id) || a.name.localeCompare(b.name, "es"));
}

function indexOf(fields: string[], ...names: string[]): number {
  const lower = fields.map((f) => f.toLowerCase());
  for (const name of names) {
    const i = lower.indexOf(name.toLowerCase());
    if (i >= 0) return i;
  }
  return -1;
}

function findField(fields: string[], exact: string[], patterns: RegExp[]): number {
  const exactHit = indexOf(fields, ...exact);
  if (exactHit >= 0) return exactHit;
  return fields.findIndex((field) => patterns.some((re) => re.test(field)));
}

function cell(row: unknown[], i: number): string {
  if (i < 0 || i >= row.length || row[i] == null) return "";
  return String(row[i]).replace(/\[img:[^\]]+\]/g, "").trim();
}

/**
 * Race Result list groups look like `#2_MX 1`. The numeric prefix is the
 * group-filter index, NOT `config.contests` id. Always trust the name.
 */
export function parseGroupKey(key: string): { groupIndex: string; name: string } {
  const match = key.match(/^#(\d+)_(.*)$/);
  if (match) return { groupIndex: match[1], name: match[2].trim() };
  const stripped = key.replace(/^#/, "").trim();
  return { groupIndex: "", name: stripped };
}

function contestIdByName(contests: Contest[]): Map<string, Contest> {
  const map = new Map<string, Contest>();
  for (const contest of contests) {
    const key = contestKey(contest.name, contest.id);
    if (key && !map.has(key)) map.set(key, contest);
  }
  return map;
}

function rowsFromList(
  payload: ListPayload,
  contests: Contest[],
): { rowsByContest: Record<string, RankingRow[]>; groupNames: string[] } {
  const fields = payload.DataFields ?? [];
  const iBib = indexOf(fields, "BIB", "Bib");
  const iId = indexOf(fields, "ID");
  const iPlace = indexOf(fields, "AUTORANK.p", "AUTORANK", "RANK1.p", "RANK1");
  const iName = indexOf(fields, "MostrarNombre", "AnzeigeName", "Lastname", "Name");
  const iNum = indexOf(fields, "NºPiloto", "Numero", "Number");
  const iBike = indexOf(fields, "Marca", "Bike", "Moto");
  const iCity = indexOf(fields, "CITY", "City");
  const iClub = indexOf(fields, "CLUB", "Club");
  const iLaps = findField(
    fields,
    ["Número", "Laps", "LAP", "MANGA1_NUM", "Num.V"],
    [/^MANGA\d+_NUM$/i, /^NUM(\.V|VUELTA)?$/i],
  );
  const iTime = findField(
    fields,
    ["SELECTORTIMETEXT", "MANGA1_TOTAL", "TIME1", "ChipTime", "Time"],
    [/^MANGA\d+_TOTAL$/i, /TIMETEXT/i, /TOTAL/i],
  );
  const iGap = fields.findIndex((f) => /gap|dif/i.test(f) || f.startsWith("if("));
  const iBest = findField(
    fields,
    ["VueltaMin", "BestLap", "MANGA1_MIN"],
    [/^MANGA\d+_MIN$/i, /BestLap|VueltaMin|ULTMV/i],
  );

  const byName = contestIdByName(contests);
  const grouped: Record<string, RankingRow[]> = {};
  const groupNames: string[] = [];
  const data = payload.data;
  const entries: Array<[string, unknown[]]> = [];
  if (Array.isArray(data)) {
    entries.push(["all", data]);
  } else if (data && typeof data === "object") {
    for (const [key, value] of Object.entries(data)) {
      if (Array.isArray(value)) entries.push([key, value]);
    }
  }

  for (const [key, list] of entries) {
    const { groupIndex, name } = parseGroupKey(key);
    const matched = byName.get(contestKey(name)) ?? null;
    // Prefer Race Result contest id from config (by name). Never use the
    // list group-filter index as contest id — it diverges on many events.
    const contestId = matched?.id || (groupIndex && /^\d{1,8}$/.test(groupIndex) ? groupIndex : "");
    if (!contestId) continue;
    if (!matched && name) {
      contests.push({ id: contestId, name });
      byName.set(contestKey(name, contestId), { id: contestId, name });
    }
    groupNames.push(matched?.name || name || contestId);

    const rows: RankingRow[] = [];
    for (const raw of list) {
      if (!Array.isArray(raw)) continue;
      const placeLabel = cell(raw, iPlace);
      const placeMatch = placeLabel.match(/(\d+)/);
      rows.push({
        bib: cell(raw, iBib),
        participantId: cell(raw, iId) || cell(raw, iBib),
        place: placeMatch ? Number(placeMatch[1]) : null,
        placeLabel,
        name: cell(raw, iName),
        number: cell(raw, iNum),
        bike: cell(raw, iBike),
        city: cell(raw, iCity),
        club: cell(raw, iClub),
        laps: cell(raw, iLaps),
        time: cell(raw, iTime),
        gap: iGap >= 0 ? cell(raw, iGap) : "",
        bestLap: cell(raw, iBest),
        points: null,
        pointsSource: "none",
        isNew: false,
        blockedByNewRule: false,
        photoData: null,
        brandId: null,
        logoData: null,
      });
    }
    grouped[contestId] = rows;
  }
  return { rowsByContest: grouped, groupNames };
}

function orderContests(
  contests: Contest[],
  rowsByContest: Record<string, RankingRow[]>,
  groupOrder: string[],
): Contest[] {
  const withRows = contests.filter((contest) => (rowsByContest[contest.id]?.length ?? 0) > 0);
  const pool = withRows.length > 0 ? withRows : contests;
  if (groupOrder.length === 0) {
    return [...pool].sort(
      (a, b) => Number(a.id) - Number(b.id) || a.name.localeCompare(b.name, "es"),
    );
  }
  const order = new Map(groupOrder.map((name, index) => [contestKey(name), index]));
  return [...pool].sort((a, b) => {
    const ai = order.get(contestKey(a.name, a.id));
    const bi = order.get(contestKey(b.name, b.id));
    if (ai != null && bi != null && ai !== bi) return ai - bi;
    if (ai != null) return -1;
    if (bi != null) return 1;
    return a.name.localeCompare(b.name, "es");
  });
}

function sampleEvent(eventId: string, reason: string): LoadedEvent {
  return {
    eventId,
    eventName: SAMPLE_EVENT_NAME,
    server: "my.raceresult.com",
    contests: SAMPLE_CONTESTS,
    listName: "EN VIVO WEB",
    eventOver: true,
    sample: true,
    rankingLive: false,
    rowsByContest: Object.fromEntries(
      Object.entries(SAMPLE_ROWS).map(([id, rows]) => [id, rows.map((row) => ({ ...row }))]),
    ),
    error: reason,
  };
}

export async function loadPublishedEvent(eventId: string): Promise<LoadedEvent> {
  const id = assertEventId(eventId);
  try {
    // Siempre pestaña Resultados (`/results/config`). Nunca `/live/config`.
    const config = (await getJson(
      `https://my.raceresult.com/${id}/${RESULTS_PAGE}/config?lang=es`,
    )) as PublishConfig;
    if (!config?.key || !config.contests) {
      return sampleEvent(id, "La configuración pública del evento no trajo listas.");
    }
    const tabUrl = (config.Tab?.URLName || RESULTS_PAGE).toLowerCase();
    if (tabUrl === "live") {
      return sampleEvent(
        id,
        "Race Result devolvió la pestaña Live; Puntajes solo importa Resultados.",
      );
    }
    const host = rrHost(config.server);
    const listName = pickListName(config);
    if (!listName) {
      return sampleEvent(id, "La pestaña Resultados no tiene listas públicas.");
    }
    // `f` must be present (even empty). Omitting it makes RR return only the
    // first group-filter value instead of every category.
    const params = new URLSearchParams();
    params.set("key", config.key);
    params.set("listname", listName);
    params.set("page", RESULTS_PAGE);
    params.set("contest", "0");
    params.set("r", "all");
    params.set("l", "0");
    params.set("f", "");
    const payload = (await getJson(
      `https://${host}/${id}/${RESULTS_PAGE}/list?${params.toString()}`,
    )) as ListPayload;
    const configured = contestsFromConfig(config);
    const { rowsByContest, groupNames } = rowsFromList(payload, configured);
    const filterOrder =
      payload.groupFilters?.flatMap((filter) => filter.Values ?? [])?.filter(Boolean) ?? [];
    const orderHints = filterOrder.length > 0 ? filterOrder : groupNames;
    const visible = orderContests(configured, rowsByContest, orderHints);
    return {
      eventId: id,
      eventName: config.eventname || `Evento ${id}`,
      server: host,
      contests: visible.length > 0 ? visible : configured,
      listName: payload.list?.ListName || listName,
      eventOver: Boolean(config.EventOver),
      sample: false,
      rankingLive: true,
      rowsByContest,
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo leer Race Result";
    return sampleEvent(id, `Usando datos de muestra: ${message}`);
  }
}

function fieldNameOf(item: unknown): string | null {
  if (!item || typeof item !== "object") return null;
  const rec = item as Record<string, unknown>;
  for (const key of ["Name", "name", "Field", "field", "Label", "label"]) {
    if (typeof rec[key] === "string" && rec[key]) return String(rec[key]);
  }
  return null;
}

function collectFieldNames(body: unknown): string[] {
  const names: string[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    const name = fieldNameOf(value);
    if (name) names.push(name);
  };
  visit(body);
  return [...new Set(names)];
}

async function simpleGet(eventId: string, path: string, query: Record<string, string> = {}) {
  const params = new URLSearchParams(query);
  const qs = params.toString();
  return getJson(
    `https://api.raceresult.com/${eventId}/${apiKey()}/${path}${qs ? `?${qs}` : ""}`,
  );
}

async function simplePost(eventId: string, path: string, body: unknown, query: Record<string, string> = {}) {
  const params = new URLSearchParams(query);
  const qs = params.toString();
  return getJson(`https://api.raceresult.com/${eventId}/${apiKey()}/${path}${qs ? `?${qs}` : ""}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function ensureWebToken(): Promise<Token> {
  if (webToken?.access_token) return webToken;
  const body = (await getJson("https://api.raceresult.com/api/token/get", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ apikey: apiKey() }).toString(),
  })) as Token;
  if (!body?.access_token) throw new Error("Race Result no devolvió un token");
  webToken = body;
  return body;
}

async function webGet(eventId: string, path: string, query: Record<string, string> = {}) {
  const token = await ensureWebToken();
  const params = new URLSearchParams(query);
  const qs = params.toString();
  return getJson(`https://api.raceresult.com/_${eventId}/api/${path}${qs ? `?${qs}` : ""}`, {
    headers: {
      authorization: `${token.token_type || "Bearer"} ${token.access_token}`,
    },
  });
}

async function webPost(eventId: string, path: string, body: unknown, query: Record<string, string> = {}) {
  const token = await ensureWebToken();
  const params = new URLSearchParams(query);
  const qs = params.toString();
  return getJson(`https://api.raceresult.com/_${eventId}/api/${path}${qs ? `?${qs}` : ""}`, {
    method: "POST",
    headers: {
      authorization: `${token.token_type || "Bearer"} ${token.access_token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

async function trySimpleThenWeb<T>(
  eventId: string,
  run: (mode: "simple" | "web") => Promise<T>,
): Promise<T> {
  try {
    return await run("simple");
  } catch {
    return await run("web");
  }
}

export async function detectPointsField(eventId: string, preferred?: string | null): Promise<string | null> {
  if (!hasApiKey()) return preferred ?? null;
  const id = assertEventId(eventId);
  const names = new Set<string>();
  for (const path of ["fields/get", "userdefinedfields/get"]) {
    try {
      const body = await trySimpleThenWeb(id, (mode) =>
        mode === "simple" ? simpleGet(id, path) : webGet(id, path),
      );
      for (const name of collectFieldNames(body)) names.add(name);
    } catch {
      /* endpoint not available on this event */
    }
  }
  if (preferred && names.has(preferred)) return preferred;
  const scored = [...names].find((name) => POINT_FIELD_RE.test(name));
  if (scored) return scored;
  if (preferred) return preferred;
  return names.has("Puntaje") ? "Puntaje" : names.has("Points") ? "Points" : "Puntaje";
}

export async function readPointsFromEventApi(
  eventId: string,
  field: string,
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (!hasApiKey() || !field) return result;
  const id = assertEventId(eventId);
  try {
    const body = await trySimpleThenWeb(id, (mode) =>
      mode === "simple"
        ? simpleGet(id, "data/list", {
            fields: `Bib,${field}`,
            listformat: "JSON",
            listFormat: "JSON",
          })
        : webGet(id, "data/list", {
            fields: `Bib,${field}`,
            listFormat: "JSON",
          }),
    );
    const rows = Array.isArray(body) ? body : [];
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const bib = String(row[0] ?? "").trim();
      const value = Number(row[1]);
      if (bib && Number.isFinite(value)) result.set(bib, value);
    }
  } catch {
    /* public ranking still works without this */
  }
  return result;
}

export async function writePoints(options: {
  eventId: string;
  field: string;
  rows: Array<{ bib: string; points: number }>;
}): Promise<{ ok: boolean; error: string | null }> {
  if (!hasApiKey()) {
    return { ok: false, error: "No hay RACERESULT_API_KEY configurada." };
  }
  const id = assertEventId(options.eventId);
  const field = options.field.trim();
  if (!field || /[^A-Za-z0-9._áéíóúÁÉÍÓÚñÑºª -]/.test(field)) {
    return { ok: false, error: "Nombre de campo de puntaje inválido." };
  }
  const payload = options.rows
    .filter((row) => /^\d{1,8}$/.test(row.bib) && Number.isFinite(row.points))
    .slice(0, 2000)
    .map((row) => ({
      Bib: Number(row.bib),
      FieldName: field,
      Value: row.points,
    }));
  if (payload.length === 0) return { ok: false, error: "No hay filas válidas para guardar." };

  try {
    await trySimpleThenWeb(id, (mode) =>
      mode === "simple"
        ? simplePost(id, "part/savevaluearray", payload, { nohistory: "0" })
        : webPost(id, "part/savevaluearray", payload, { noHistory: "0" }),
    );
    return { ok: true, error: null };
  } catch (first) {
    try {
      const fieldsBody = payload.map((row) => ({
        Bib: String(row.Bib),
        [field]: String(row.Value),
      }));
      await trySimpleThenWeb(id, (mode) =>
        mode === "simple"
          ? simplePost(id, "part/savefields", fieldsBody, { nohistory: "0" })
          : webPost(id, "part/savefields", fieldsBody, { noHistory: "0" }),
      );
      return { ok: true, error: null };
    } catch (second) {
      const message =
        second instanceof Error
          ? second.message
          : first instanceof Error
            ? first.message
            : "Race Result rechazó la escritura";
      return { ok: false, error: message };
    }
  }
}
