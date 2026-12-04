import { errorJson, json, requireViewer } from "@/lib/auth";
import { getBlockStandings } from "@/lib/standings";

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
    const url = new URL(request.url);
    const contest = url.searchParams.get("contest");
    const standings = await getBlockStandings(assertBlockId(blockId), contest);
    return json({ standings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo calcular el acumulado";
    const status = message.includes("no encontrado") ? 404 : 400;
    return errorJson(message, status);
  }
}
