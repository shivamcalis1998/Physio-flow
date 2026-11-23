"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Archive, UserPlus, Loader2, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PatientFormDialog } from "./patient-form";
import { toast } from "@/components/ui/sonner";
import { setPatientStatus, invitePatientAccount, deletePatient } from "@/lib/actions/patients";
import type { Patient } from "@/lib/supabase/database.types";

export function PatientActions({
  patient,
  redirectTo,
}: {
  patient: Patient;
  /** Where to send the admin after a successful delete (e.g. the profile page
   *  should return to the list). Omit on the list to just refresh in place. */
  redirectTo?: string;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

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
