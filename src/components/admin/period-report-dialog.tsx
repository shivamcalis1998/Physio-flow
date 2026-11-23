"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FileBarChart, Share2, Loader2 } from "lucide-react";
import { PdfActions } from "@/components/shared/pdf-actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { sharePeriodReport } from "@/lib/actions/reports";

function firstOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}
function today() {
  return new Date().toISOString().slice(0, 10);
}

export function PeriodReportDialog({
  patientId,
  defaultRate,
  label = "Period report",
  variant = "outline",
}: {
  patientId: string;
  defaultRate: number | null;
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [from, setFrom] = React.useState(firstOfMonth());
  const [to, setTo] = React.useState(today());
  const [rate, setRate] = React.useState(defaultRate != null ? String(defaultRate) : "");
  const [sharing, setSharing] = React.useState(false);

  const rateNum = Number(rate) || 0;
  const query = `from=${from}&to=${to}&rate=${rateNum}`;

  async function onShare() {
    setSharing(true);
    const res = await sharePeriodReport(patientId, from, to, rateNum);
    setSharing(false);
    if (!res.ok) return toast.error(res.error ?? "Could not share");
    toast.success("Report shared with the patient");
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size="sm">
          <FileBarChart className="h-4 w-4" /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Treatment &amp; billing report</DialogTitle>
          <DialogDescription>
            Pick a date range (e.g. a month). The report lists days covered, exercises and the
            payment total (completed days × rate).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="from">From</Label>
              <Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="to">To</Label>
              <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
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
              Total bills <strong>completed</strong> days at this rate. Saved per patient when you
              edit their details.
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <PdfActions
            url={`/admin/patients/${patientId}/period-report/pdf?${query}`}
            filename={`billing-report_${from}_to_${to}.pdf`}
            title="Treatment & billing report"
            shareText="Here is your physiotherapy treatment & billing report."
          />
          <Button onClick={onShare} disabled={sharing}>
            {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
            Share with patient
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
