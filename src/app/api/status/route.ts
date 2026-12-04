import { defaultEventId } from "@/lib/event-id";
import { errorJson, json, requireViewer } from "@/lib/auth";
import { hasApiKey } from "@/lib/raceresult";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    return json({
      defaultEventId: defaultEventId(),
      apiConfigured: hasApiKey(),
      simulated: Boolean(identity.simulated),
    });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "Error de estado", 500);
  }
}
