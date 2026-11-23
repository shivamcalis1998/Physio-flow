/**
 * Build PDF response headers. When the request carries `?dl=1` the browser is
 * told to download the file (attachment) instead of rendering it inline — this
 * is what lets an installed PWA / mobile save or share the PDF directly instead
 * of punting it to Drive/Gmail.
 */
export function pdfHeaders(req: Request, filename: string): Record<string, string> {
  const dl = new URL(req.url).searchParams.get("dl");
  const disposition = dl === "1" || dl === "true" ? "attachment" : "inline";
  return {
    "Content-Type": "application/pdf",
    "Content-Disposition": `${disposition}; filename="${filename}"`,
    "Cache-Control": "no-store",
  };
}
