function downloadDataUrl(filename: string, href: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.click();
}

export async function dataUrlsToPngFiles(
  images: string[],
  nameForIndex: (index: number) => string,
): Promise<File[]> {
  return Promise.all(
    images.map(async (image, index) => {
      const res = await fetch(image);
      const blob = await res.blob();
      return new File([blob], nameForIndex(index), { type: "image/png" });
    }),
  );
}

export type ShareGraphicsResult =
  | { kind: "shared" }
  | { kind: "aborted" }
  | { kind: "fallback"; message: string };

/**
 * Web Share after async PNG/canvas work often loses the transient user activation.
 * Try file share when possible; on NotAllowedError / gesture loss, fall back to
 * clipboard + download. Never call text-only share after async — same restriction.
 */
export async function shareGeneratedGraphics(options: {
  files: File[];
  imageHrefs: string[];
  title: string;
  text: string;
}): Promise<ShareGraphicsResult> {
  const { files, imageHrefs, title, text } = options;
  const payload: ShareData = { files, title, text };

  if (typeof navigator.share === "function") {
    const canShareFiles =
      typeof navigator.canShare !== "function" || navigator.canShare(payload);

    if (canShareFiles) {
      try {
        await navigator.share(payload);
        return { kind: "shared" };
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return { kind: "aborted" };
        }
        // Gesture lost or share rejected → fall through to download/clipboard.
      }
    }
  }

  try {
    if (typeof navigator.clipboard?.writeText === "function") {
      await navigator.clipboard.writeText(text);
    }
  } catch {
    // Clipboard may also require a gesture; downloads still help the user.
  }

  files.forEach((file, index) => {
    const href = imageHrefs[index];
    if (href) downloadDataUrl(file.name, href);
  });

  const message =
    typeof navigator.share === "function"
      ? "El navegador ya no permite compartir tras generar la imagen. Se copió el texto y se descargaron las imágenes."
      : "Este navegador no comparte archivos. Se copió el texto y se descargaron las imágenes.";

  return { kind: "fallback", message };
}
