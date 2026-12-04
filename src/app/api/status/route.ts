import { defaultEventId } from "@/lib/event-id";
import { errorJson, json, requireViewer } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    return json({
      defaultEventId: defaultEventId(),
      // Race Result es solo lectura; no pedimos ni exponemos API key.
      apiConfigured: false,
      simulated: Boolean(identity.simulated),
    });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "Error de estado", 500);
  }
}
