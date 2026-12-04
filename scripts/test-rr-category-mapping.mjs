/**
 * Verifica import desde Race Result RESULTADOS (nunca Live) y mapeo por nombre
 * de categoría (no por índice #N_ del group-filter).
 *
 * Uso: node scripts/test-rr-category-mapping.mjs [eventId...]
 * Default: 385417 (fallaba) y 438079 (regresión).
 */

const FETCH_MS = 25_000;
const RESULTS_PAGE = "results";

function contestKey(name, fallbackId = "") {
  const key = String(name || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
  return key || fallbackId;
}

function parseGroupKey(key) {
  const match = String(key).match(/^#(\d+)_(.*)$/);
  if (match) return { groupIndex: match[1], name: match[2].trim() };
  return { groupIndex: "", name: String(key).replace(/^#/, "").trim() };
}

function isLiveyListName(name) {
  return /\b(live|en\s*vivo|clasificaci[oó]n|timing)\b/i.test(name);
}

function isResultsListName(name) {
  return /\b(resultados?|competencia|manga|final|carrera|oficial)\b/i.test(name);
}

function pickListName(config) {
  const lists = (config.Tab?.Config?.Lists ?? config.TabConfig?.Lists ?? []).filter(
    (item) => item.Name,
  );
  const unlocked = lists.filter((item) => !item.Mode);
  const pool = unlocked.length > 0 ? unlocked : lists;
  if (pool.length === 0) return "";
  const ranked = [...pool].sort((a, b) => {
    const score = (name) =>
      (isResultsListName(name) ? 0 : 2) + (isLiveyListName(name) ? 3 : 0);
    const diff = score(a.Name) - score(b.Name);
    if (diff !== 0) return diff;
    return a.Name.localeCompare(b.Name, "es");
  });
  return ranked[0]?.Name || "";
}

async function getJson(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_MS),
    headers: { accept: "application/json", "user-agent": "cronopy-puntajes-test/1.0" },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  return response.json();
}

function fieldIndex(fields, ...names) {
  const lower = fields.map((f) => String(f).toLowerCase());
  for (const name of names) {
    const i = lower.indexOf(name.toLowerCase());
    if (i >= 0) return i;
  }
  return -1;
}

function summarize(payload) {
  const fields = payload.DataFields || [];
  const iPlace = fieldIndex(fields, "AUTORANK.p", "AUTORANK");
  const iBib = fieldIndex(fields, "BIB", "Bib");
  const iNum = fieldIndex(fields, "NºPiloto", "Numero", "Number");
  const iName = fieldIndex(fields, "MostrarNombre", "AnzeigeName", "Lastname", "Name");
  const out = {};
  for (const [key, list] of Object.entries(payload.data || {})) {
    if (!Array.isArray(list)) continue;
    const { name } = parseGroupKey(key);
    out[contestKey(name)] = {
      name,
      rows: list.map((row) => ({
        place: String(iPlace >= 0 ? row[iPlace] ?? "" : ""),
        bib: String(iBib >= 0 ? row[iBib] ?? "" : ""),
        number: String(iNum >= 0 ? row[iNum] ?? "" : ""),
        name: String(iName >= 0 ? row[iName] ?? "" : ""),
      })),
    };
  }
  return out;
}

function mapByConfigName(config, payload) {
  const contests = Object.entries(config.contests || {}).map(([id, name]) => ({
    id: String(id),
    name: String(name),
  }));
  const byName = new Map();
  for (const contest of contests) {
    const key = contestKey(contest.name, contest.id);
    if (key && !byName.has(key)) byName.set(key, contest);
  }
  const rowsByContest = {};
  let collisions = 0;
  for (const [key, list] of Object.entries(payload.data || {})) {
    if (!Array.isArray(list)) continue;
    const { groupIndex, name } = parseGroupKey(key);
    const matched = byName.get(contestKey(name));
    if (!matched) throw new Error(`Grupo RR sin contest de config: ${key}`);
    if (groupIndex && groupIndex !== matched.id) collisions += 1;
    rowsByContest[matched.id] = list;
  }
  return { contests, rowsByContest, collisions };
}

async function checkEvent(eventId) {
  const resultsConfig = await getJson(
    `https://my.raceresult.com/${eventId}/${RESULTS_PAGE}/config?lang=es`,
  );
  const tabUrl = String(resultsConfig.Tab?.URLName || RESULTS_PAGE).toLowerCase();
  if (tabUrl === "live") {
    throw new Error(`${eventId}: config de Resultados apunta a Live`);
  }

  let liveConfig = null;
  try {
    liveConfig = await getJson(`https://my.raceresult.com/${eventId}/live/config?lang=es`);
  } catch {
    /* algunos eventos no publican Live */
  }

  const host = String(resultsConfig.server || "my.raceresult.com")
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .toLowerCase();
  const listName = pickListName(resultsConfig);
  if (!listName) throw new Error(`${eventId}: sin lista en Resultados`);

  const params = new URLSearchParams();
  params.set("key", resultsConfig.key);
  params.set("listname", listName);
  params.set("page", RESULTS_PAGE);
  params.set("contest", "0");
  params.set("r", "all");
  params.set("l", "0");
  params.set("f", "");
  const payload = await getJson(
    `https://${host}/${eventId}/${RESULTS_PAGE}/list?${params}`,
  );
  if ((payload.list?.ListName || listName).toLowerCase() === "clasificacion" && liveConfig) {
    const liveLists = liveConfig.Tab?.Config?.Lists || [];
    if (liveLists.some((item) => item.Name === payload.list?.ListName)) {
      throw new Error(`${eventId}: se importó lista Live CLASIFICACION`);
    }
  }

  const { contests, rowsByContest, collisions } = mapByConfigName(resultsConfig, payload);
  const resultsSummary = summarize(payload);

  // Cada categoría con filas debe coincidir con el filtro público f=nombre.
  let checked = 0;
  for (const contest of contests) {
    const rows = rowsByContest[contest.id];
    if (!rows?.length) continue;
    const filteredParams = new URLSearchParams(params);
    filteredParams.set("f", contest.name);
    const filtered = await getJson(
      `https://${host}/${eventId}/${RESULTS_PAGE}/list?${filteredParams}`,
    );
    const filteredSummary = summarize(filtered);
    const want = resultsSummary[contestKey(contest.name)];
    const got = filteredSummary[contestKey(contest.name)];
    if (!want || !got) throw new Error(`${eventId} ${contest.name}: sin datos filtrados`);
    const a = want.rows.map((row) => `${row.place}|${row.bib}|${row.name}`).join(";");
    const b = got.rows.map((row) => `${row.place}|${row.bib}|${row.name}`).join(";");
    if (a !== b) {
      throw new Error(`${eventId} ${contest.name}: orden/participantes ≠ Resultados filtrados`);
    }
    checked += 1;
  }

  // Si hay Live, debe diferir en al menos una categoría o en el set de grupos
  // (prueba de que no estamos leyendo Live por accidente en eventos como 385417).
  let liveDiffered = false;
  if (liveConfig?.key) {
    const liveList = pickListName(liveConfig) || liveConfig.Tab?.Config?.Lists?.[0]?.Name;
    if (liveList && liveList !== listName) {
      try {
        const liveParams = new URLSearchParams();
        liveParams.set("key", liveConfig.key);
        liveParams.set("listname", liveList);
        liveParams.set("page", "live");
        liveParams.set("contest", "0");
        liveParams.set("r", "all");
        liveParams.set("l", "0");
        liveParams.set("f", "");
        const livePayload = await getJson(
          `https://${host}/${eventId}/live/list?${liveParams}`,
        );
        const liveSummary = summarize(livePayload);
        const resultKeys = Object.keys(resultsSummary).sort().join("|");
        const liveKeys = Object.keys(liveSummary).sort().join("|");
        liveDiffered = resultKeys !== liveKeys;
        if (!liveDiffered) {
          for (const key of Object.keys(resultsSummary)) {
            const a = resultsSummary[key]?.rows?.map((r) => `${r.place}|${r.bib}`).join(";");
            const b = liveSummary[key]?.rows?.map((r) => `${r.place}|${r.bib}`).join(";");
            if (a && b && a !== b) {
              liveDiffered = true;
              break;
            }
          }
        }
      } catch {
        liveDiffered = true;
      }
    }
  }

  return {
    eventId,
    eventName: resultsConfig.eventname,
    listName,
    tab: tabUrl,
    categoriesChecked: checked,
    groupIndexCollisions: collisions,
    liveDiffered,
    ok: true,
  };
}

const targets = process.argv.slice(2);
const events = targets.length > 0 ? targets : ["385417", "438079"];

for (const eventId of events) {
  const result = await checkEvent(eventId);
  console.log(
    `OK ${result.eventId} tab=${result.tab} list="${result.listName}" · ${result.categoriesChecked} categorías · colisiones id/grupo=${result.groupIndexCollisions} · liveDistinto=${result.liveDiffered} · ${result.eventName}`,
  );
}
