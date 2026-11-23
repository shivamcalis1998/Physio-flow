"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  MoreHorizontal,
  Pencil,
  CheckCircle2,
  XCircle,
  Ban,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AppointmentFormDialog } from "./appointment-form";
import { AppointmentStatusBadge } from "@/components/shared/status-badge";
import { toast } from "@/components/ui/sonner";
import { setAppointmentStatus, deleteAppointment } from "@/lib/actions/appointments";
import { formatDate, formatTime, APPOINTMENT_TYPE_LABEL } from "@/lib/utils";
import type { Appointment, AppointmentStatus } from "@/lib/supabase/database.types";

interface PatientOption {
  id: string;
  full_name: string;
}

export function AppointmentRow({
  appointment,
  patients,
  patientName,
  showDate = true,
}: {
  appointment: Appointment;
  patients: PatientOption[];
  patientName?: string;
  showDate?: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  async function mark(status: AppointmentStatus) {
    setBusy(true);
    const res = await setAppointmentStatus(appointment.id, status);
    setBusy(false);
    if (res.ok) {
      toast.success(`Marked ${status}`);
      router.refresh();
    } else {
      toast.error(res.error ?? "Failed");
    }
  }

  async function onDelete() {
    setBusy(true);
    const res = await deleteAppointment(appointment.id);
    setBusy(false);
    setDelOpen(false);
    if (res.ok) {
      toast.success("Appointment deleted");
      router.refresh();
    } else {
      toast.error(res.error ?? "Failed");
    }
  }

  return (
    <div className="flex items-center gap-4 rounded-lg border bg-card p-3">
      <div className="w-14 shrink-0 text-sm font-medium tabular-nums text-muted-foreground">
        {formatTime(appointment.starts_at)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {patientName ?? APPOINTMENT_TYPE_LABEL[appointment.type]}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {showDate ? `${formatDate(appointment.starts_at)} · ` : ""}
          {APPOINTMENT_TYPE_LABEL[appointment.type]}
        </p>
      </div>
      <AppointmentStatusBadge status={appointment.status} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" disabled={busy} aria-label="Appointment actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4" /> Edit / reschedule
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => mark("completed")}>
            <CheckCircle2 className="h-4 w-4" /> Mark completed
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => mark("missed")}>
            <XCircle className="h-4 w-4" /> Mark missed
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => mark("cancelled")}>
            <Ban className="h-4 w-4" /> Cancel
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => setDelOpen(true)}
          >
            <Trash2 className="h-4 w-4" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AppointmentFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        patients={patients}
        appointment={appointment}
        lockPatient={patients.length <= 1}
      />
      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title="Delete appointment?"
        description="This permanently removes the appointment. This cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={onDelete}
      />
    </div>
  );
}
