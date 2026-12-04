import { errorJson, json, requireAdmin, requireUser } from "@/lib/auth";
import { createModalityBlock, listModalityBlocks } from "@/lib/modalities";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  try {
    const blocks = await listModalityBlocks();
    return json({ blocks });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudieron leer los bloques", 500);
  }
}

export async function POST(request: Request) {
  const user = await requireAdmin(request);
  if (user instanceof Response) return user;
  try {
    const body = (await request.json()) as {
      modality?: string;
      eventRef?: string;
      label?: string | null;
    };
    if (!body.modality || !body.eventRef) {
      return errorJson("Elegí una modalidad y un evento de Race Result.");
    }
    const block = await createModalityBlock({
      modality: body.modality,
      eventRef: body.eventRef,
      label: body.label,
    });
    return json({ ok: true, block });
  } catch (error) {
    return errorJson(error instanceof Error ? error.message : "No se pudo crear el bloque", 400);
  }
}
