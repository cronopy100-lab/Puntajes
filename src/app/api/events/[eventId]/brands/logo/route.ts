import { errorJson, json, requireViewer } from "@/lib/auth";
import { assertEventId } from "@/lib/event-id";
import { saveBrandLogo } from "@/lib/scores";

export const dynamic = "force-dynamic";

type Body = {
  brandId?: string;
  logoData?: string;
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
    if (!body.brandId || !body.logoData) {
      return errorJson("Faltan la marca o el archivo del logo.");
    }
    const saved = await saveBrandLogo({
      brandId: body.brandId,
      logoData: body.logoData,
      championshipId: body.blockId,
    });
    return json({ ok: true, ...saved });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo guardar el logo de marca", 400);
  }
}
