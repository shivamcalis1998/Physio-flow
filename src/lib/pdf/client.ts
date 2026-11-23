/**
 * Browser-side helpers for downloading / sharing a server-generated PDF.
 * Imported only by client components. Appending `?dl=1` makes the route reply
 * with an attachment disposition so saving/sharing works inside an installed
 * PWA and on mobile (instead of being handed off to Drive/Gmail).
 */

function withDownloadFlag(url: string): string {
  return url + (url.includes("?") ? "&" : "?") + "dl=1";
}

export async function fetchPdfBlob(url: string): Promise<Blob> {
  const res = await fetch(withDownloadFlag(url), { credentials: "same-origin" });
  if (!res.ok) throw new Error("Could not generate the PDF");
  return res.blob();
}

export function saveBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
}

export async function downloadPdf(url: string, filename: string): Promise<void> {
  saveBlob(await fetchPdfBlob(url), filename);
}

/**
 * Returns "shared" if the native share sheet was used, "downloaded" on fallback.
 * Throws only when the user cancels the share sheet (AbortError).
 *
 * Note: the share sheet (WhatsApp, Gmail…) works on mobile, where the file
 * fetch stays inside the click's user-gesture window. On desktop the fetch
 * usually outlives that window — share() then throws a gesture/permission
 * error, which we treat as "not available" and fall back to a plain download.
 */
export async function sharePdf(
  url: string,
  filename: string,
  title?: string,
  text?: string
): Promise<"shared" | "downloaded"> {
  const blob = await fetchPdfBlob(url);
  const file = new File([blob], filename, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: title ?? filename, text: text ?? title ?? "" });
      return "shared";
    } catch (e) {
      // User dismissed the sheet — let the caller treat it as a no-op.
      if ((e as Error).name === "AbortError") throw e;
      // Gesture/permission/other failure (typical on desktop) → download instead.
    }
  }
  saveBlob(blob, filename);
  return "downloaded";
}
