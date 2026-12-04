import { errorJson, json, logoutRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const setCookie = await logoutRequest(request);
    return json({ ok: true }, 200, { headers: { "set-cookie": setCookie } });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo cerrar sesión", 500);
  }
}
