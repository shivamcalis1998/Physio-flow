"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MoreHorizontal,
  Pencil,
  Archive,
  UserPlus,
  Loader2,
  Trash2,
  CheckCircle2,
  SkipForward,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PatientFormDialog } from "./patient-form";
import { toast } from "@/components/ui/sonner";
import { setPatientStatus, invitePatientAccount, deletePatient } from "@/lib/actions/patients";
import { markProgramDay } from "@/lib/actions/programs";
import type { Patient } from "@/lib/supabase/database.types";

export function PatientActions({
  patient,
  redirectTo,
  program,
}: {
  patient: Patient;
  /** Where to send the admin after a successful delete (e.g. the profile page
   *  should return to the list). Omit on the list to just refresh in place. */
  redirectTo?: string;
  /** When provided (active program), enables quick Mark completed/skipped. */
  program?: { id: string; current_day: number } | null;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [markOpen, setMarkOpen] = React.useState(false);
  const [skipOpen, setSkipOpen] = React.useState(false);
  const [startTime, setStartTime] = React.useState("");
  const [endTime, setEndTime] = React.useState("");
  const [dayNote, setDayNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function onMarkCompleted() {
    if (!program) return;
    setBusy(true);
    const res = await markProgramDay(program.id, patient.id, "completed", dayNote, {
      startedAt: startTime,
      endedAt: endTime,
    });
    setBusy(false);
    if (res.ok) {
      setMarkOpen(false);
      setStartTime("");
      setEndTime("");
      setDayNote("");
      toast.success(`Day ${program.current_day} completed`);
      router.refresh();
    } else {
      toast.error(res.error ?? "Could not mark the day");
    }
  }

  async function onMarkSkipped() {
    if (!program) return;
    setBusy(true);
    const res = await markProgramDay(program.id, patient.id, "skipped", dayNote);
    setBusy(false);
    setSkipOpen(false);
    if (res.ok) {
      setDayNote("");
      toast.success(`Day ${program.current_day} skipped`);
      router.refresh();
    } else {
      toast.error(res.error ?? "Could not mark the day");
    }
  }

  async function onArchive() {
    setBusy(true);
    const res = await setPatientStatus(patient.id, "archived");
    setBusy(false);
    setArchiveOpen(false);
    if (res.ok) {
      toast.success("Patient archived");
      router.refresh();
    } else {
      toast.error(res.error ?? "Could not archive");
    }
  }

  async function onDelete() {
    setBusy(true);
    const res = await deletePatient(patient.id);
    setBusy(false);
    setDeleteOpen(false);
    if (res.ok) {
      toast.success("Patient deleted");
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    } else {
      toast.error(res.error ?? "Could not delete");
    }
  }

  async function onInvite() {
    setBusy(true);
    const res = await invitePatientAccount(patient.id);
    setBusy(false);
    if (res.ok) {
      toast.success(`Invite sent to ${res.data?.email}`);
      router.refresh();
    } else {
      toast.error(res.error ?? "Could not send invite");
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Patient actions">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {program ? (
            <>
              <DropdownMenuItem onSelect={() => setMarkOpen(true)}>
                <CheckCircle2 className="h-4 w-4 text-success" /> Mark Day {program.current_day}{" "}
                completed
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setSkipOpen(true)}>
                <SkipForward className="h-4 w-4" /> Mark Day {program.current_day} skipped
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4" /> Edit details
          </DropdownMenuItem>
          {!patient.profile_id ? (
            <DropdownMenuItem onSelect={onInvite} disabled={!patient.email}>
              <UserPlus className="h-4 w-4" /> Invite to portal
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setArchiveOpen(true)}>
            <Archive className="h-4 w-4" /> Archive
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" /> Delete permanently
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Quick "mark completed" with optional visit timing */}
      <Dialog open={markOpen} onOpenChange={setMarkOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Mark Day {program?.current_day} completed</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="qm-start" className="text-xs text-muted-foreground">
                  Visit start
                </Label>
                <Input
                  id="qm-start"
                  type="time"
                  className="w-[8.5rem]"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qm-end" className="text-xs text-muted-foreground">
                  Visit end
                </Label>
                <Input
                  id="qm-end"
                  type="time"
                  className="w-[8.5rem]"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </div>
            </div>
            <Textarea
              rows={2}
              placeholder="Optional note for this day…"
              value={dayNote}
              onChange={(e) => setDayNote(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Timing is optional — it&apos;s shown to the patient and on the bill.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMarkOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={onMarkCompleted} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Mark completed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={skipOpen}
        onOpenChange={setSkipOpen}
        title={`Mark Day ${program?.current_day} as skipped?`}
        description="This logs today's day as skipped and advances to the next day."
        confirmLabel="Mark skipped"
        loading={busy}
        onConfirm={onMarkSkipped}
      />

      <PatientFormDialog patient={patient} open={editOpen} onOpenChange={setEditOpen} />

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title="Archive this patient?"
        description={`${patient.full_name} will be moved to the archive. Their records are kept and can be restored later.`}
        confirmLabel="Archive"
        destructive
        loading={busy}
        onConfirm={onArchive}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this patient permanently?"
        description={`${patient.full_name} and ALL of their data — appointments, sessions, programs, progress, plans and shared reports${patient.profile_id ? ", plus their portal login" : ""} — will be permanently deleted. This cannot be undone. To keep the records, use Archive instead.`}
        confirmLabel="Delete permanently"
        destructive
        loading={busy}
        onConfirm={onDelete}
      />
    </>
  );
}
