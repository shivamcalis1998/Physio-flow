"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Share2, Send, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import { shareFullReport } from "@/lib/actions/reports";
import { fetchPdfBlob, saveBlob } from "@/lib/pdf/client";

type Mode = "download" | "share" | "patient";

function firstOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}
function today() {
  return new Date().toISOString().slice(0, 10);
}

const SECTIONS = [
  { key: "bill", label: "Bill", hint: "Charges, billable days & total" },
  { key: "assessment", label: "Assessment", hint: "Body-map pain assessments" },
  { key: "summary", label: "Summary", hint: "Overview, sessions & progress" },
] as const;

const MODE_META: Record<Mode, { title: string; confirm: string }> = {
  download: { title: "Download report", confirm: "Download PDF" },
  share: { title: "Share report", confirm: "Share" },
  patient: { title: "Share with patient", confirm: "Send to patient" },
};

export function PeriodReportDialog({
  patientId,
  defaultRate,
  variant = "default",
}: {
  patientId: string;
  defaultRate: number | null;
  /** kept for call-site compatibility; the first button uses it */
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<Mode>("download");
  const [from, setFrom] = React.useState(firstOfMonth());
  const [to, setTo] = React.useState(today());
  const [rate, setRate] = React.useState(defaultRate != null ? String(defaultRate) : "");
  const [inc, setInc] = React.useState({ bill: true, assessment: true, summary: true });
  const [busy, setBusy] = React.useState(false);

  const rateNum = Number(rate) || 0;
  const chosen = (Object.keys(inc) as (keyof typeof inc)[]).filter((k) => inc[k]);
  const query = `from=${from}&to=${to}&rate=${rateNum}&inc=${chosen.join(",")}`;
  const url = `/admin/patients/${patientId}/full-report/pdf?${query}`;
  const filename = `report_${from}_to_${to}.pdf`;
  const shareText = "Here is your physiotherapy report.";

  // Warm the PDF per URL so "Share" can fire the native sheet inside the tap
  // (an awaited fetch would expire the gesture and fall back to a download).
  const blobCache = React.useRef<Map<string, Blob>>(new Map());
  const blobPromises = React.useRef<Map<string, Promise<Blob>>>(new Map());
  const ensureBlob = React.useCallback((u: string): Promise<Blob> => {
    const cached = blobCache.current.get(u);
    if (cached) return Promise.resolve(cached);
    let pr = blobPromises.current.get(u);
    if (!pr) {
      pr = fetchPdfBlob(u).then((b) => {
        blobCache.current.set(u, b);
        return b;
      });
      blobPromises.current.set(u, pr);
    }
    return pr;
  }, []);

  // Pre-fetch the current PDF while the dialog is open (debounced for the rate
  // field), so Download/Share act instantly when confirmed.
  React.useEffect(() => {
    if (!open || chosen.length === 0) return;
    const t = setTimeout(() => ensureBlob(url).catch(() => {}), 350);
    return () => clearTimeout(t);
  }, [open, url, chosen.length, ensureBlob]);

  function start(m: Mode) {
    setMode(m);
    setOpen(true);
  }

  async function run() {
    if (chosen.length === 0) {
      toast.error("Pick at least one section to include.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "download") {
        saveBlob(await ensureBlob(url), filename);
        setOpen(false);
      } else if (mode === "share") {
        // Use the warmed blob so share() stays inside the tap gesture.
        const blob = blobCache.current.get(url) ?? (await ensureBlob(url));
        const file = new File([blob], filename, { type: "application/pdf" });
        const nav = navigator as Navigator & {
          canShare?: (d?: ShareData) => boolean;
          share?: (d: ShareData) => Promise<void>;
        };
        if (nav.canShare && nav.canShare({ files: [file] }) && nav.share) {
          await nav.share({ files: [file], title: "Physiotherapy report", text: shareText });
        } else {
          saveBlob(blob, filename);
          toast.success("PDF saved — attach it in WhatsApp or email to share.");
        }
        setOpen(false);
      } else {
        const res = await shareFullReport(patientId, from, to, rateNum, inc);
        if (!res.ok) {
          toast.error(res.error ?? "Could not share");
          return;
        }
        toast.success("Report shared with the patient");
        setOpen(false);
        router.refresh();
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        toast.error((e as Error).message || "Something went wrong");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={variant} size="sm" onClick={() => start("download")}>
          <Download className="h-4 w-4" /> Download
        </Button>
        <Button variant="outline" size="sm" onClick={() => start("share")}>
          <Share2 className="h-4 w-4" /> Share
        </Button>
        <Button variant="outline" size="sm" onClick={() => start("patient")}>
          <Send className="h-4 w-4" /> Share with patient
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{MODE_META[mode].title}</DialogTitle>
            <DialogDescription>
              Set the date range and pick which sections to include. The daily charge applies only
              when the bill is included.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Date range — always shown; filters every section below. */}
            <div className="space-y-1.5">
              <Label>Date range</Label>
              <div className="grid grid-cols-2 gap-4">
                <DatePicker value={from} onChange={setFrom} />
                <DatePicker value={to} onChange={setTo} min={from} />
              </div>
              <p className="text-xs text-muted-foreground">
                Bill, assessments and summary all use this range.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Include in the PDF</Label>
              <div className="space-y-1.5">
                {SECTIONS.map((s) => (
                  <label
                    key={s.key}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-2.5"
                  >
                    <Checkbox
                      checked={inc[s.key]}
                      onCheckedChange={(v) =>
                        setInc((prev) => ({ ...prev, [s.key]: v === true }))
                      }
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{s.label}</span>
                      <span className="block text-xs text-muted-foreground">{s.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Charge — only relevant when the Bill is included. */}
            {inc.bill ? (
              <div className="space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <Label htmlFor="rate">Charge per day (₹)</Label>
                <Input
                  id="rate"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="e.g. 500"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Bills completed days in the selected range at this rate.
                </p>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={run} disabled={busy || chosen.length === 0}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : mode === "download" ? (
                <Download className="h-4 w-4" />
              ) : mode === "patient" ? (
                <Send className="h-4 w-4" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              {MODE_META[mode].confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
