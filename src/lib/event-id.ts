export const DEFAULT_EVENT_ID = "438079";
export const DEFAULT_EVENT_URL = `https://my.raceresult.com/${DEFAULT_EVENT_ID}/`;

const EVENT_ID_RE = /^\d{3,12}$/;
const URL_ID_RE = /raceresult\.com\/(\d{3,12})(?:\/|$|\?|#)/i;

export function parseEventRef(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const fromUrl = raw.match(URL_ID_RE);
  if (fromUrl) return fromUrl[1];
  if (EVENT_ID_RE.test(raw)) return raw;
  return null;
}

export function assertEventId(id: string): string {
  if (!EVENT_ID_RE.test(id)) {
    throw new Error("ID de evento inválido. Usá el número o una URL my.raceresult.com/123456/");
  }
  return id;
}

export function eventPageUrl(eventId: string): string {
  return `https://my.raceresult.com/${assertEventId(eventId)}/`;
}

export function defaultEventId(): string {
  const fromEnv = process.env.RACERESULT_EVENT_ID?.trim() ?? "";
  if (EVENT_ID_RE.test(fromEnv)) return fromEnv;
  return DEFAULT_EVENT_ID;
}
