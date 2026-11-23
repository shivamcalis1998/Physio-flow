"use client";

import * as React from "react";
import { Download, Share2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { downloadPdf, sharePdf } from "@/lib/pdf/client";

/**
 * Download + Share buttons for a server-generated PDF.
 * Share opens the OS share sheet (WhatsApp, Gmail…) with the PDF attached,
 * falling back to a plain download where file sharing isn't supported.
 */
export function PdfActions({
  url,
  filename,
  title,
  shareText,
  size = "sm",
  variant = "outline",
  showShare = true,
  downloadLabel = "Download",
}: {
  url: string;
  filename: string;
  title?: string;
  shareText?: string;
  size?: React.ComponentProps<typeof Button>["size"];
  variant?: React.ComponentProps<typeof Button>["variant"];
  showShare?: boolean;
  downloadLabel?: string;
}) {
  const [busy, setBusy] = React.useState<null | "download" | "share">(null);

  async function onDownload() {
    setBusy("download");
    try {
      await downloadPdf(url, filename);
    } catch (e) {
      toast.error((e as Error).message || "Download failed");
    } finally {
      setBusy(null);
    }
  }

  async function onShare() {
    setBusy("share");
    try {
      const how = await sharePdf(url, filename, title, shareText);
      if (how === "downloaded") {
        toast.success("PDF saved — attach it in WhatsApp or email to share.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        toast.error((e as Error).message || "Share failed");
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant={variant} size={size} onClick={onDownload} disabled={busy !== null}>
        {busy === "download" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        {downloadLabel}
      </Button>
      {showShare ? (
        <Button variant={variant} size={size} onClick={onShare} disabled={busy !== null}>
          {busy === "share" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Share2 className="h-4 w-4" />
          )}
          Share
        </Button>
      ) : null}
    </div>
  );
}
