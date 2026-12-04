import { errorJson, json, requireViewer } from "@/lib/auth";
import { assertEventId } from "@/lib/event-id";
import { getRanking } from "@/lib/scores";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const { eventId } = await context.params;
    const url = new URL(request.url);
    const contestId = url.searchParams.get("contest") ?? undefined;
    const blockId = url.searchParams.get("block") ?? undefined;
    if (contestId && !/^\d{1,8}$/.test(contestId)) {
      return errorJson("Carrera inválida.");
    }
    const ranking = await getRanking(assertEventId(eventId), contestId, blockId ?? undefined);
    return json(ranking);
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo leer el evento", 400);
  }
}
