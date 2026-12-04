import { errorJson, getSessionUser, json, seedStatus } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const [user, seed] = await Promise.all([getSessionUser(request), seedStatus()]);
    return json({
      user,
      seed,
    });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo leer la sesión", 500);
  }
}
