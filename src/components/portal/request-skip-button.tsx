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
import { toast } from "@/components/ui/sonner";
import { requestSkipDay } from "@/lib/actions/programs";

export function RequestSkipButton({ programId, day }: { programId: string; day: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    setBusy(true);
    const res = await requestSkipDay(programId, note || undefined);
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Could not send request");
    toast.success("Skip request sent — the clinic will confirm.");
    setOpen(false);
    setNote("");
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <SkipForward className="h-4 w-4" /> Request to skip Day {day}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request to skip Day {day}?</DialogTitle>
          <DialogDescription>
            This sends a request to the clinic. Khushboo will confirm it — the day is only
            marked once she does.
          </DialogDescription>
        </DialogHeader>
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
