import { errorJson, json, requireViewer } from "@/lib/auth";
import { assertEventId } from "@/lib/event-id";
import { saveGraphics } from "@/lib/scores";
import type { GraphicSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const { eventId } = await context.params;
    const body = (await request.json()) as Partial<GraphicSettings>;
    const saved = await saveGraphics(assertEventId(eventId), {
      title: body.title || "Nacional de Velocross",
      roundName: body.roundName || "Fecha",
      accent: body.accent || "#e10600",
      background: body.background || "#0b0d12",
      ink: body.ink || "#f4f1ea",
      layout: body.layout || "both",
      aspect: body.aspect || "post",
    });
    return json({ ok: true, graphics: saved });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo guardar el diseño", 400);
  }
}
