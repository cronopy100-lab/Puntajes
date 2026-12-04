import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
let pool: pg.Pool | undefined;

type GlobalDb = typeof globalThis & {
  __puntajesPgPool?: pg.Pool;
  __puntajesPgliteV5?: Promise<PGlite>;
};

const globalDb = globalThis as GlobalDb;

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    pool ??= globalDb.__puntajesPgPool ?? new pg.Pool({ connectionString: databaseUrl, max: 5 });
    globalDb.__puntajesPgPool = pool;
    return (await pool.query(text, params)).rows as T[];
  }
  // globalThis: Next puede evaluar este módulo una vez por ruta; sin esto cada API
  // tendría su propio PGlite vacío y el acumulado no vería los puntajes guardados.
  globalDb.__puntajesPgliteV5 ??= startLocal().catch((error: unknown) => {
    globalDb.__puntajesPgliteV5 = undefined;
    throw error;
  });
  return (await (await globalDb.__puntajesPgliteV5).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite();
  const files = (await readdir("migrations").catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(`migrations/${file}`, "utf8"));
  }
  return db;
}
