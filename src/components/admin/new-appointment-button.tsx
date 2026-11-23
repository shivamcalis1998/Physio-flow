"use client";

import * as React from "react";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppointmentFormDialog } from "./appointment-form";

interface PatientOption {
  id: string;
  full_name: string;
}

export function NewAppointmentButton({
  patients,
  defaultPatientId,
  lockPatient = false,
  label = "New appointment",
  variant = "default",
}: {
  patients: PatientOption[];
  defaultPatientId?: string;
  lockPatient?: boolean;
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <CalendarPlus className="h-4 w-4" /> {label}
      </Button>
      <AppointmentFormDialog
        open={open}
        onOpenChange={setOpen}
        patients={patients}
        defaultPatientId={defaultPatientId}
        lockPatient={lockPatient}
      />
    </>
  );
}
