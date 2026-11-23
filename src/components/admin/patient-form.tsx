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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { createPatient, updatePatient } from "@/lib/actions/patients";
import type { Patient } from "@/lib/supabase/database.types";

// Preset suggestions — pickable from a dropdown, but a custom value can still
// be typed. Keeps data entry fast and consistent across patients.
const GENDER_OPTIONS = ["Male", "Female", "Other"];
const DIAGNOSIS_OPTIONS = [
  "Osteoarthritis - Knee",
  "Total Knee Replacement (TKR)",
  "Hip Replacement (THR)",
  "Frozen Shoulder",
  "Rotator Cuff Injury",
  "Cervical Spondylosis",
  "Lumbar Spondylosis",
  "Low Back Pain",
  "Sciatica",
  "Ankle Sprain",
  "Plantar Fasciitis",
  "Tennis Elbow",
  "ACL Reconstruction",
  "Post-fracture Rehabilitation",
  "Stroke (Hemiplegia)",
  "Parkinson's Disease",
  "Sports Injury",
  "Postural Dysfunction",
];
const PAIN_LOCATION_OPTIONS = [
  "Knee",
  "Shoulder",
  "Neck",
  "Lower back",
  "Upper back",
  "Hip",
  "Ankle",
  "Foot",
  "Wrist",
  "Elbow",
  "Hand",
  "Leg",
  "Arm",
];

function Suggestions({ id, options }: { id: string; options: string[] }) {
  return (
    <datalist id={id}>
      {options.map((o) => (
        <option key={o} value={o} />
      ))}
    </datalist>
  );
}

type FormValues = {
  full_name: string;
  date_of_birth: string;
  gender: string;
  phone: string;
  email: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  medical_history: string;
  previous_surgeries: string;
  previous_injuries: string;
  diagnosis: string;
  main_complaint: string;
  pain_location: string;
  initial_pain_score: string;
  planned_sessions: string;
  day_rate: string;
  treatment_status: "active" | "inactive" | "completed" | "archived";
};

function toDefaults(p?: Patient | null): FormValues {
  return {
    full_name: p?.full_name ?? "",
    date_of_birth: p?.date_of_birth ?? "",
    gender: p?.gender ?? "",
    phone: p?.phone ?? "",
    email: p?.email ?? "",
    address: p?.address ?? "",
    emergency_contact_name: p?.emergency_contact_name ?? "",
    emergency_contact_phone: p?.emergency_contact_phone ?? "",
    medical_history: p?.medical_history ?? "",
    previous_surgeries: p?.previous_surgeries ?? "",
    previous_injuries: p?.previous_injuries ?? "",
    diagnosis: p?.diagnosis ?? "",
    main_complaint: p?.main_complaint ?? "",
    pain_location: p?.pain_location ?? "",
    initial_pain_score: p?.initial_pain_score != null ? String(p.initial_pain_score) : "",
    planned_sessions: p?.planned_sessions != null ? String(p.planned_sessions) : "",
    day_rate: p?.day_rate != null ? String(p.day_rate) : "",
    treatment_status: p?.treatment_status ?? "active",
  };
}

export function PatientFormDialog({
  patient,
  open,
  onOpenChange,
  trigger,
}: {
  patient?: Patient | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = open !== undefined;
  const dialogOpen = isControlled ? open : internalOpen;
  const setOpen = isControlled ? onOpenChange! : setInternalOpen;

  const isEdit = Boolean(patient);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ defaultValues: toDefaults(patient) });

  React.useEffect(() => {
    if (dialogOpen) reset(toDefaults(patient));
  }, [dialogOpen, patient, reset]);

  async function onSubmit(values: FormValues) {
    const payload = { ...values };
    const result = isEdit
      ? await updatePatient(patient!.id, payload)
      : await createPatient(payload);

    if (!result.ok) {
      toast.error(result.error ?? "Something went wrong");
      return;
    }
    toast.success(isEdit ? "Patient updated" : "Patient added");
    setOpen(false);
    const data = result.data as { id?: string } | undefined;
    if (!isEdit && data?.id) {
      router.push(`/admin/patients/${data.id}`);
    } else {
      router.refresh();
    }
  }

  return (
    <Dialog open={dialogOpen} onOpenChange={setOpen}>
      {trigger}
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit patient" : "Add patient"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update this patient's personal and clinical details."
              : "Register a new patient. You can invite them to the portal afterwards."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <section className="space-y-4">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Personal
            </h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="full_name">Full name *</Label>
                <Input id="full_name" {...register("full_name", { required: true })} />
                {errors.full_name ? (
                  <p className="text-xs text-destructive">Name is required.</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label>Date of birth</Label>
                <DatePicker
                  value={watch("date_of_birth")}
                  max={new Date().toISOString().slice(0, 10)}
                  onChange={(v) => setValue("date_of_birth", v, { shouldDirty: true })}
                  placeholder="Select date of birth"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gender">Gender</Label>
                <Input id="gender" placeholder="Select or type" list="gender-options" {...register("gender")} />
                <Suggestions id="gender-options" options={GENDER_OPTIONS} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" {...register("phone")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register("email")} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="address">Address</Label>
                <Input id="address" {...register("address")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emergency_contact_name">Emergency contact</Label>
                <Input id="emergency_contact_name" {...register("emergency_contact_name")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="emergency_contact_phone">Emergency phone</Label>
                <Input id="emergency_contact_phone" {...register("emergency_contact_phone")} />
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Clinical
            </h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="diagnosis">Diagnosis</Label>
                <Input id="diagnosis" placeholder="Select or type" list="diagnosis-options" {...register("diagnosis")} />
                <Suggestions id="diagnosis-options" options={DIAGNOSIS_OPTIONS} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pain_location">Pain location</Label>
                <Input id="pain_location" placeholder="Select or type" list="pain-location-options" {...register("pain_location")} />
                <Suggestions id="pain-location-options" options={PAIN_LOCATION_OPTIONS} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="main_complaint">Main complaint</Label>
                <Textarea id="main_complaint" rows={2} {...register("main_complaint")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="initial_pain_score">Initial pain score (0–10)</Label>
                <Input
                  id="initial_pain_score"
                  type="number"
                  min={0}
                  max={10}
                  {...register("initial_pain_score")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="planned_sessions">Planned sessions</Label>
                <Input
                  id="planned_sessions"
                  type="number"
                  min={0}
                  {...register("planned_sessions")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="day_rate">Charge per day (₹)</Label>
                <Input
                  id="day_rate"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="e.g. 500"
                  {...register("day_rate")}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="medical_history">Medical history</Label>
                <Textarea id="medical_history" rows={2} {...register("medical_history")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="previous_surgeries">Previous surgeries</Label>
                <Textarea id="previous_surgeries" rows={2} {...register("previous_surgeries")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="previous_injuries">Previous injuries</Label>
                <Textarea id="previous_injuries" rows={2} {...register("previous_injuries")} />
              </div>
              <div className="space-y-1.5">
                <Label>Treatment status</Label>
                <Select
                  value={watch("treatment_status")}
                  onValueChange={(v) =>
                    setValue("treatment_status", v as FormValues["treatment_status"])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </section>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isEdit ? "Save changes" : "Add patient"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
