"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Eye, EyeOff, Trash2, FileDown, Share2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import { setPlanPublished, deleteExercisePlan } from "@/lib/actions/exercise-plans";
import { downloadPdf, sharePdf } from "@/lib/pdf/client";

export function PlanActions({
  planId,
  patientId,
  published,
}: {
  planId: string;
  patientId: string;
  published: boolean;
}) {
  const router = useRouter();
  const [delOpen, setDelOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  async function togglePublish() {
    setBusy(true);
    const res = await setPlanPublished(planId, patientId, !published);
    setBusy(false);
    if (res.ok) {
      toast.success(!published ? "Plan published" : "Plan unpublished");
      router.refresh();
    } else toast.error(res.error ?? "Failed");
  }

  const pdfUrl = `/admin/plans/${planId}/pdf`;
  const pdfName = "exercise-prescription.pdf";

  async function onDownload() {
    try {
      await downloadPdf(pdfUrl, pdfName);
    } catch (e) {
      toast.error((e as Error).message || "Download failed");
    }
  }

  async function onSharePdf() {
    try {
      const how = await sharePdf(pdfUrl, pdfName, "Exercise prescription");
      if (how === "downloaded") toast.success("PDF saved — attach it to share.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message || "Share failed");
    }
  }

  async function onDelete() {
    setBusy(true);
    const res = await deleteExercisePlan(planId, patientId);
    setBusy(false);
    setDelOpen(false);
    if (res.ok) {
      toast.success("Plan deleted");
      router.refresh();
    } else toast.error(res.error ?? "Failed");
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" disabled={busy} aria-label="Plan actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onDownload}>
            <FileDown className="h-4 w-4" /> Download PDF
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onSharePdf}>
            <Share2 className="h-4 w-4" /> Share PDF
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={togglePublish}>
            {published ? (
              <>
                <EyeOff className="h-4 w-4" /> Unpublish
              </>
            ) : (
              <>
                <Eye className="h-4 w-4" /> Publish
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => setDelOpen(true)}
          >
            <Trash2 className="h-4 w-4" /> Delete plan
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title="Delete this exercise plan?"
        description="The plan and its exercises will be removed. This cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={onDelete}
      />
    </>
  );
}
