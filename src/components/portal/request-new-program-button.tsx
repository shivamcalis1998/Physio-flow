"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { requestNewProgram } from "@/lib/actions/programs";

export function RequestNewProgramButton({
  variant = "default",
}: {
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  async function onClick() {
    setBusy(true);
    const res = await requestNewProgram();
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Could not send request");
    setSent(true);
    toast.success("Request sent — the clinic will be in touch");
    router.refresh();
  }

  if (sent) {
    return (
      <Button variant="outline" disabled>
        <CheckCircle2 className="h-4 w-4 text-success" /> Request sent
      </Button>
    );
  }

  return (
    <Button variant={variant} onClick={onClick} disabled={busy}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarPlus className="h-4 w-4" />}
      Request a new program
    </Button>
  );
}
