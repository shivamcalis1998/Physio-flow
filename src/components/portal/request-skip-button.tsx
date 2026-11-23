"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { SkipForward, Loader2 } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DateRangePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import { requestSkipDay } from "@/lib/actions/programs";

function tomorrowIso() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("en-CA");
}

export function RequestSkipButton({ programId }: { programId: string; day?: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [range, setRange] = React.useState<{ from: string; to: string }>({ from: "", to: "" });
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const minDate = tomorrowIso();

  React.useEffect(() => {
    if (open) {
      setRange({ from: "", to: "" });
      setNote("");
    }
  }, [open]);

  async function submit() {
    if (!range.from) return toast.error("Pick the date(s) you'd like to skip.");
    setBusy(true);
    const res = await requestSkipDay(programId, range.from, range.to || range.from, note || undefined);
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Could not send request");
    toast.success("Skip request sent — the clinic will confirm.");
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <SkipForward className="h-4 w-4" /> Request a skip day
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request to skip day(s)</DialogTitle>
          <DialogDescription>
            Pick one future date, or a range of dates, you won&apos;t be able to attend. Khushboo
            will Accept or Deny it. You can only have one pending request at a time.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Date(s) to skip *</Label>
            <DateRangePicker
              from={range.from}
              to={range.to}
              min={minDate}
              onChange={setRange}
              placeholder="Pick a date or range"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="skip-note">Reason (optional)</Label>
            <Textarea
              id="skip-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. feeling unwell, travelling…"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Send request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
