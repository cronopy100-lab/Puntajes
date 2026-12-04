import { errorJson, json, requireViewer } from "@/lib/auth";
import { assertEventId } from "@/lib/event-id";
import { saveRiderMedia } from "@/lib/scores";

export const dynamic = "force-dynamic";

type Body = {
  contestId?: string;
  contestName?: string;
  name?: string;
  photoData?: string | null;
  brandId?: string | null;
  logoData?: string | null;
  blockId?: string;
};

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    await context.params.then(({ eventId }) => assertEventId(eventId));
    const body = (await request.json()) as Body;
    if (!body.contestId || !body.name) return errorJson("Faltan piloto o carrera.");
    const saved = await saveRiderMedia({
      contestId: body.contestId,
      contestName: body.contestName || body.contestId,
      name: body.name,
      photoData: body.photoData,
      brandId: body.brandId,
      logoData: body.logoData,
      championshipId: body.blockId,
    });
    return json({ ok: true, ...saved });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo guardar la foto o el logo", 400);
  }
}
