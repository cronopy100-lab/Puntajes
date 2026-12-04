import { defaultEventId } from "@/lib/event-id";
import { errorJson, json, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  try {
    return json({
      defaultEventId: defaultEventId(),
      // Race Result es solo lectura; no pedimos ni exponemos API key.
      apiConfigured: false,
      role: user.role,
      username: user.username,
    });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "Error de estado", 500);
  }
}
