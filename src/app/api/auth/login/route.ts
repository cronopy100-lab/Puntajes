import { errorJson, json, loginWithPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const result = await loginWithPassword(body.username ?? "", body.password ?? "");
    if ("error" in result) return errorJson(result.error, result.status);
    return json(
      { ok: true, user: result.user },
      200,
      { headers: { "set-cookie": result.setCookie } },
    );
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo iniciar sesión", 500);
  }
}
