import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { AppRole, AppUser } from "@/lib/auth-types";
import { sql } from "@/lib/db";

export type { AppRole, AppUser } from "@/lib/auth-types";

const COOKIE_NAME = "puntajes_session";
const SESSION_DAYS = 14;
const SCRYPT_KEYLEN = 64;

type GlobalAuth = typeof globalThis & {
  __puntajesAuthSeed?: Promise<void>;
};

const globalAuth = globalThis as GlobalAuth;

function json(data: unknown, status = 200, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  headers.set("cache-control", "private, no-store");
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  return new Response(JSON.stringify(data), { ...init, status, headers });
}

export function errorJson(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export { json };

function isProduction(): boolean {
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL) || Boolean(process.env.CURSOR_APP_ID);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT_KEYLEN);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [algo, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  try {
    const expected = Buffer.from(hashHex, "hex");
    const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    if (trimmed.slice(0, eq) === name) {
      return decodeURIComponent(trimmed.slice(eq + 1));
    }
  }
  return null;
}

function sessionCookie(token: string, maxAgeSec: number): string {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`,
  ];
  if (isProduction()) parts.push("Secure");
  return parts.join("; ");
}

function clearSessionCookie(): string {
  const parts = [
    `${COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isProduction()) parts.push("Secure");
  return parts.join("; ");
}

async function upsertSeedUser(role: AppRole, usernameRaw: string | undefined, passwordRaw: string | undefined) {
  const username = usernameRaw?.trim() ?? "";
  const password = passwordRaw ?? "";
  if (!username || !password) return;
  const existing = await sql<{ id: string }>(
    "select id from app_users where username = $1 limit 1",
    [username],
  );
  const passwordHash = hashPassword(password);
  if (existing[0]) {
    await sql(
      "update app_users set password_hash = $1, role = $2 where id = $3",
      [passwordHash, role, existing[0].id],
    );
    return;
  }
  await sql(
    "insert into app_users (id, username, password_hash, role) values ($1, $2, $3, $4)",
    [`${role}-${randomBytes(8).toString("hex")}`, username, passwordHash, role],
  );
}

export async function ensureAuthSeeded(): Promise<void> {
  globalAuth.__puntajesAuthSeed ??= (async () => {
    await upsertSeedUser(
      "admin",
      process.env.AUTH_ADMIN_USERNAME,
      process.env.AUTH_ADMIN_PASSWORD,
    );
    await upsertSeedUser(
      "user",
      process.env.AUTH_USER_USERNAME,
      process.env.AUTH_USER_PASSWORD,
    );
  })().catch((error: unknown) => {
    globalAuth.__puntajesAuthSeed = undefined;
    throw error;
  });
  await globalAuth.__puntajesAuthSeed;
}

export async function seedStatus(): Promise<{
  adminConfigured: boolean;
  userConfigured: boolean;
  hasUsers: boolean;
}> {
  await ensureAuthSeeded();
  const rows = await sql<{ role: string; count: string }>(
    "select role, count(*)::text as count from app_users group by role",
  );
  const byRole = Object.fromEntries(rows.map((row) => [row.role, Number(row.count)]));
  return {
    adminConfigured: Boolean(process.env.AUTH_ADMIN_USERNAME?.trim() && process.env.AUTH_ADMIN_PASSWORD),
    userConfigured: Boolean(process.env.AUTH_USER_USERNAME?.trim() && process.env.AUTH_USER_PASSWORD),
    hasUsers: (byRole.admin ?? 0) + (byRole.user ?? 0) > 0,
  };
}

async function readSessionUser(request: Request): Promise<AppUser | null> {
  await ensureAuthSeeded();
  const token = parseCookie(request.headers.get("cookie"), COOKIE_NAME);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const rows = await sql<{
    id: string;
    username: string;
    role: AppRole;
    expires_at: string | Date;
  }>(
    `select u.id, u.username, u.role, s.expires_at
     from app_sessions s
     join app_users u on u.id = s.user_id
     where s.token_hash = $1
     limit 1`,
    [tokenHash],
  );
  const row = rows[0];
  if (!row) return null;
  const expires = new Date(row.expires_at).getTime();
  if (!Number.isFinite(expires) || expires <= Date.now()) {
    await sql("delete from app_sessions where token_hash = $1", [tokenHash]);
    return null;
  }
  return { id: row.id, username: row.username, role: row.role };
}

export async function getSessionUser(request: Request): Promise<AppUser | null> {
  try {
    return await readSessionUser(request);
  } catch {
    return null;
  }
}

export async function requireUser(request: Request): Promise<AppUser | Response> {
  const user = await getSessionUser(request);
  if (!user) return errorJson("Tenés que iniciar sesión.", 401);
  return user;
}

export async function requireAdmin(request: Request): Promise<AppUser | Response> {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (user.role !== "admin") {
    return errorJson("Solo el administrador puede hacer este cambio.", 403);
  }
  return user;
}

/** Compat: cualquier usuario autenticado (antes Cursor identity). */
export async function requireViewer(request: Request): Promise<AppUser | Response> {
  return requireUser(request);
}

export async function loginWithPassword(
  usernameRaw: string,
  password: string,
): Promise<{ user: AppUser; setCookie: string } | { error: string; status: number }> {
  await ensureAuthSeeded();
  const username = usernameRaw.trim();
  if (!username || !password) {
    return { error: "Ingresá usuario y contraseña.", status: 400 };
  }
  const rows = await sql<{ id: string; username: string; role: AppRole; password_hash: string }>(
    "select id, username, role, password_hash from app_users where username = $1 limit 1",
    [username],
  );
  const row = rows[0];
  if (!row || !verifyPassword(password, row.password_hash)) {
    return { error: "Usuario o contraseña incorrectos.", status: 401 };
  }
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sql(
    "insert into app_sessions (token_hash, user_id, expires_at) values ($1, $2, $3)",
    [hashToken(token), row.id, expiresAt.toISOString()],
  );
  await sql("delete from app_sessions where expires_at < now()");
  return {
    user: { id: row.id, username: row.username, role: row.role },
    setCookie: sessionCookie(token, SESSION_DAYS * 24 * 60 * 60),
  };
}

export async function logoutRequest(request: Request): Promise<string> {
  const token = parseCookie(request.headers.get("cookie"), COOKIE_NAME);
  if (token) {
    await sql("delete from app_sessions where token_hash = $1", [hashToken(token)]);
  }
  return clearSessionCookie();
}
