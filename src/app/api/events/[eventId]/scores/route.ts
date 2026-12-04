import { errorJson, json, requireViewer } from "@/lib/auth";
import { assertEventId } from "@/lib/event-id";
import { saveScores } from "@/lib/scores";

export const dynamic = "force-dynamic";

type Body = {
  contestId?: string;
  contestName?: string;
  field?: string;
  roundCount?: number | null;
  roundNumber?: number | null;
  blockId?: string;
  rows?: Array<{
    bib?: string;
    participantId?: string;
    name?: string;
    points?: number | null;
    isNew?: boolean;
  }>;
};

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const { eventId } = await context.params;
    const body = (await request.json()) as Body;
    if (!body?.contestId || !Array.isArray(body.rows)) {
      return errorJson("Faltan carrera o filas.");
    }
    const result = await saveScores({
      eventId: assertEventId(eventId),
      contestId: body.contestId,
      contestName: body.contestName,
      field: body.field,
      roundCount: body.roundCount,
      roundNumber: body.roundNumber,
      championshipId: body.blockId,
      rows: body.rows.map((row) => ({
        bib: String(row.bib ?? ""),
        participantId: row.participantId,
        name: row.name,
        points: row.points ?? null,
        isNew: row.isNew,
      })),
    });
    return json(result, result.ok ? 200 : 400);
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo guardar", 400);
  }
}
