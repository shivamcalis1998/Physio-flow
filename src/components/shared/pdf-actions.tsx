"use client";

import * as React from "react";
import { Download, Share2, Loader2, MessageCircle, Mail, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { downloadPdf, sharePdf } from "@/lib/pdf/client";

/**
 * Download + Share buttons for a server-generated PDF.
 *
 * On mobile the Share button opens the OS share sheet (WhatsApp, Gmail…) with
 * the PDF attached. On desktop — where attaching a file to a web share isn't
 * supported — it opens a small menu (WhatsApp / Email / Copy message) and
 * downloads the PDF so it's ready to attach, instead of silently downloading.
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
  const [canNativeShare, setCanNativeShare] = React.useState(false);

  // Can this device share a FILE natively (mobile Safari/Chrome)? Probe once.
  React.useEffect(() => {
    try {
      const nav = navigator as Navigator & { canShare?: (d?: ShareData) => boolean };
      const probe = new File([new Blob(["x"])], "probe.pdf", { type: "application/pdf" });
      setCanNativeShare(!!nav.canShare && nav.canShare({ files: [probe] }));
    } catch {
      setCanNativeShare(false);
    }
  }, []);

  const message = shareText ?? title ?? "";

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

  // Native device share sheet with the PDF attached (mobile).
  async function onDeviceShare() {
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

  // Open a channel, then download the PDF to attach. The channel window is
  // opened synchronously (inside the click) so the popup blocker allows it.
  function onChannel(channel: "whatsapp" | "email") {
    if (channel === "whatsapp") {
      window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
    } else {
      window.location.href = `mailto:?subject=${encodeURIComponent(
        title ?? "Report"
      )}&body=${encodeURIComponent(message)}`;
    }
    setBusy("share");
    downloadPdf(url, filename)
      .then(() => toast.success("PDF downloaded — attach it in the opened app."))
      .catch((e) => toast.error((e as Error).message || "Download failed"))
      .finally(() => setBusy(null));
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Message copied");
    } catch {
      toast.error("Could not copy");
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
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant={variant} size={size} disabled={busy !== null}>
              {busy === "share" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              Share
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canNativeShare ? (
              <>
                <DropdownMenuItem onSelect={onDeviceShare}>
                  <Share2 className="h-4 w-4" /> Share via device…
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <DropdownMenuItem onSelect={() => onChannel("whatsapp")}>
              <MessageCircle className="h-4 w-4 text-success" /> WhatsApp
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onChannel("email")}>
              <Mail className="h-4 w-4" /> Email
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onCopy}>
              <Copy className="h-4 w-4" /> Copy message
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onDownload}>
              <Download className="h-4 w-4" /> Download PDF
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}
