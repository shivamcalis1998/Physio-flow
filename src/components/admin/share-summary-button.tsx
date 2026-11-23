"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Share2, Loader2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { shareTreatmentSummary } from "@/lib/actions/reports";

export function ShareSummaryButton({
  patientId,
  size = "sm",
  variant = "outline",
}: {
  patientId: string;
  size?: React.ComponentProps<typeof Button>["size"];
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);

  async function onClick() {
    setBusy(true);
    const res = await shareTreatmentSummary(patientId);
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Could not share");
    setDone(true);
    toast.success("Summary shared with the patient");
    router.refresh();
    setTimeout(() => setDone(false), 3000);
  }

  return (
    <Button variant={variant} size={size} onClick={onClick} disabled={busy}>
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : done ? (
        <Check className="h-4 w-4 text-success" />
      ) : (
        <Share2 className="h-4 w-4" />
      )}
      {done ? "Shared" : "Share with patient"}
    </Button>
  );
}
