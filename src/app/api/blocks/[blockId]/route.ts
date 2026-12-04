import { errorJson, json, requireViewer } from "@/lib/auth";
import {
  deleteModalityBlock,
  getModalityBlock,
  updateModalityBlock,
} from "@/lib/modalities";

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
    const block = await getModalityBlock(assertBlockId(blockId));
    if (!block) return errorJson("Bloque no encontrado.", 404);
    return json({ block });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo leer el bloque", 400);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ blockId: string }> },
) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    const { blockId } = await context.params;
    const body = (await request.json()) as {
      modality?: string;
      eventRef?: string;
      label?: string | null;
    };
    const block = await updateModalityBlock(assertBlockId(blockId), body);
    return json({ ok: true, block });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo actualizar el bloque", 400);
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
    await deleteModalityBlock(assertBlockId(blockId));
    return json({ ok: true });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo borrar el bloque", 400);
  }
}
