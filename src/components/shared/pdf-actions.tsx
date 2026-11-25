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
import { downloadPdf, fetchPdfBlob, saveBlob } from "@/lib/pdf/client";

/**
 * Download + Share for a server-generated PDF.
 *
 * Only the native "share file" sheet can actually carry a PDF into WhatsApp /
 * Gmail — a web page cannot attach a file to a wa.me / mailto link, so those
 * can send TEXT only. To make the native sheet reliable on mobile we pre-fetch
 * the PDF when the menu opens, so tapping "Share file" fires share() instantly
 * inside the tap gesture (otherwise the download expires it and it falls back
 * to a plain save).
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
  const [canShareFile, setCanShareFile] = React.useState(false);

  // Cache the fetched PDF so a tap can share it without awaiting (which would
  // expire the gesture). Reset when the target URL changes.
  const blobRef = React.useRef<Blob | null>(null);
  const blobPromise = React.useRef<Promise<Blob> | null>(null);
  React.useEffect(() => {
    blobRef.current = null;
    blobPromise.current = null;
  }, [url]);

  const ensureBlob = React.useCallback((): Promise<Blob> => {
    if (blobRef.current) return Promise.resolve(blobRef.current);
    if (!blobPromise.current) {
      blobPromise.current = fetchPdfBlob(url).then((b) => {
        blobRef.current = b;
        return b;
      });
    }
    return blobPromise.current;
  }, [url]);

  // Can this device share a FILE natively? (mobile Safari/Chrome, some desktops)
  React.useEffect(() => {
    try {
      const nav = navigator as Navigator & { canShare?: (d?: ShareData) => boolean };
      const probe = new File([new Blob(["x"])], "probe.pdf", { type: "application/pdf" });
      setCanShareFile(!!nav.canShare && nav.canShare({ files: [probe] }));
    } catch {
      setCanShareFile(false);
    }
  }, []);

  const message = shareText ?? title ?? "";

  async function onDownload() {
    setBusy("download");
    try {
      saveBlob(await ensureBlob(), filename);
    } catch (e) {
      toast.error((e as Error).message || "Download failed");
    } finally {
      setBusy(null);
    }
  }

  // Native share sheet with the PDF attached (WhatsApp, Gmail…).
  async function onShareFile() {
    const nav = navigator as Navigator & {
      canShare?: (d?: ShareData) => boolean;
      share?: (d: ShareData) => Promise<void>;
    };
    try {
      let blob = blobRef.current;
      if (!blob) {
        setBusy("share");
        blob = await ensureBlob();
      }
      const file = new File([blob], filename, { type: "application/pdf" });
      if (nav.canShare && nav.canShare({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: title ?? filename, text: message });
      } else {
        saveBlob(blob, filename);
        toast.success("PDF saved — attach it in WhatsApp or email.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        toast.error((e as Error).message || "Share failed");
      }
    } finally {
      setBusy(null);
    }
  }

  // Text-only channels (desktop). A web link can't attach the file, so we open
  // the app with the message AND download the PDF so it's ready to attach.
  function onChannel(channel: "whatsapp" | "email") {
    if (channel === "whatsapp") {
      window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
    } else {
      window.location.href = `mailto:?subject=${encodeURIComponent(
        title ?? "Report"
      )}&body=${encodeURIComponent(message)}`;
    }
    setBusy("share");
    ensureBlob()
      .then((b) => {
        saveBlob(b, filename);
        toast.success("PDF downloaded — attach it in the opened app.");
      })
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
        <DropdownMenu
          onOpenChange={(open) => {
            // Warm the PDF so "Share file" can fire inside the tap gesture.
            if (open) ensureBlob().catch(() => {});
          }}
        >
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
          <DropdownMenuContent align="end" className="w-56">
            {canShareFile ? (
              <>
                <DropdownMenuItem onSelect={onShareFile}>
                  <Share2 className="h-4 w-4 text-primary" /> Share file (WhatsApp, Gmail…)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            ) : (
              <>
                <DropdownMenuItem onSelect={() => onChannel("whatsapp")}>
                  <MessageCircle className="h-4 w-4 text-success" /> WhatsApp (message + file)
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onChannel("email")}>
                  <Mail className="h-4 w-4" /> Email (message + file)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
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
