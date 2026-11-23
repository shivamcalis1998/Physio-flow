"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { createAppointment, updateAppointment } from "@/lib/actions/appointments";
import { durationMinutes, APPOINTMENT_TYPE_LABEL } from "@/lib/utils";
import type { Appointment } from "@/lib/supabase/database.types";

interface PatientOption {
  id: string;
  full_name: string;
}

type FormValues = {
  patient_id: string;
  date: string;
  start_time: string;
  duration: number;
  type: "initial_assessment" | "follow_up" | "treatment" | "review" | "teleconsult";
  status: "scheduled" | "completed" | "cancelled" | "missed" | "rescheduled";
  notes: string;
};

function defaultsFor(
  appt: Appointment | undefined,
  defaultPatientId: string | undefined
): FormValues {
  if (appt) {
    const start = new Date(appt.starts_at);
    return {
      patient_id: appt.patient_id,
      date: start.toISOString().slice(0, 10),
      start_time: `${String(start.getHours()).padStart(2, "0")}:${String(
        start.getMinutes()
      ).padStart(2, "0")}`,
      duration: durationMinutes(appt.starts_at, appt.ends_at),
      type: appt.type,
      status: appt.status,
      notes: appt.notes ?? "",
    };
  }
  return {
    patient_id: defaultPatientId ?? "",
    date: new Date().toISOString().slice(0, 10),
    start_time: "09:00",
    duration: 45,
    type: "treatment",
    status: "scheduled",
    notes: "",
  };
}

export function AppointmentFormDialog({
  open,
  onOpenChange,
  patients,
  appointment,
  defaultPatientId,
  lockPatient = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  patients: PatientOption[];
  appointment?: Appointment;
  defaultPatientId?: string;
  lockPatient?: boolean;
}) {
  const router = useRouter();
  const isEdit = Boolean(appointment);
  const { register, handleSubmit, reset, setValue, watch, formState: { isSubmitting } } =
    useForm<FormValues>({ defaultValues: defaultsFor(appointment, defaultPatientId) });

  React.useEffect(() => {
    if (open) reset(defaultsFor(appointment, defaultPatientId));
  }, [open, appointment, defaultPatientId, reset]);

  async function onSubmit(values: FormValues) {
    if (!values.patient_id) {
      toast.error("Please select a patient");
      return;
    }
    const res = isEdit
      ? await updateAppointment(appointment!.id, values)
      : await createAppointment(values);
    if (!res.ok) {
      toast.error(res.error ?? "Could not save appointment");
      return;
    }
    toast.success(isEdit ? "Appointment updated" : "Appointment scheduled");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit appointment" : "New appointment"}</DialogTitle>
          <DialogDescription>
            Overlapping scheduled appointments are blocked automatically.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {!lockPatient ? (
            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select
                value={watch("patient_id")}
                onValueChange={(v) => setValue("patient_id", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select patient" />
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <input type="hidden" {...register("patient_id")} />
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Date *</Label>
              <input type="hidden" {...register("date", { required: true })} />
              <DatePicker
                value={watch("date")}
                onChange={(v) => setValue("date", v, { shouldDirty: true })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="start_time">Start *</Label>
              <Input id="start_time" type="time" {...register("start_time", { required: true })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="duration">Minutes</Label>
              <Input id="duration" type="number" min={5} step={5} {...register("duration")} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={watch("type")} onValueChange={(v) => setValue("type", v as FormValues["type"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(APPOINTMENT_TYPE_LABEL).map(([v, label]) => (
                    <SelectItem key={v} value={v}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={watch("status")} onValueChange={(v) => setValue("status", v as FormValues["status"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="rescheduled">Rescheduled</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                  <SelectItem value="missed">Missed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" rows={2} {...register("notes")} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isEdit ? "Save" : "Schedule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
