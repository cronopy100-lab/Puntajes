import { errorJson, json, requireViewer } from "@/lib/auth";
import { assertEventId } from "@/lib/event-id";
import { getRanking, saveChampionship } from "@/lib/scores";

export const dynamic = "force-dynamic";

type Body = {
  roundCount?: number | null;
  roundNumber?: number | null;
  contestId?: string;
  contestName?: string;
  blockId?: string;
  nuevos?: Array<{ name?: string; isNew?: boolean }>;
};

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const { eventId } = await context.params;
    const id = assertEventId(eventId);
    const body = (await request.json()) as Body;
    await saveChampionship({
      eventId: id,
      roundCount: body.roundCount,
      roundNumber: body.roundNumber,
      contestId: body.contestId,
      contestName: body.contestName,
      championshipId: body.blockId,
      nuevos: body.nuevos
        ?.filter((row) => typeof row.name === "string")
        .map((row) => ({ name: String(row.name), isNew: Boolean(row.isNew) })),
    });
    const ranking = await getRanking(id, body.contestId, body.blockId);
    return json({ ok: true, championship: ranking.championship, rows: ranking.rows });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo guardar el reglamento", 400);
  }
}
