import { errorJson, json, requireViewer } from "@/lib/auth";
import { addEventToBlock, listBlockEvents, removeEventFromBlock } from "@/lib/modalities";

export const dynamic = "force-dynamic";

function assertBlockId(value: string): string {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new Error("Bloque inválido.");
  }
  return value;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ blockId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const { blockId } = await context.params;
    const events = await listBlockEvents(assertBlockId(blockId));
    return json({ events });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudieron leer las fechas", 400);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ blockId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const { blockId } = await context.params;
    const body = (await request.json()) as {
      eventRef?: string;
      label?: string | null;
      setCurrent?: boolean;
    };
    if (!body.eventRef) {
      return errorJson("Pegá una URL my.raceresult.com/…/ o el ID del evento.");
    }
    const block = await addEventToBlock({
      blockId: assertBlockId(blockId),
      eventRef: body.eventRef,
      label: body.label,
      setCurrent: body.setCurrent,
    });
    return json({ ok: true, block });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo agregar la fecha", 400);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ blockId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const { blockId } = await context.params;
    const url = new URL(request.url);
    const eventId = url.searchParams.get("eventId");
    if (!eventId) return errorJson("Falta eventId.");
    const block = await removeEventFromBlock(assertBlockId(blockId), eventId);
    return json({ ok: true, block });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo quitar la fecha", 400);
  }
}
