import { Badge } from "@/components/ui/badge";
import {
  APPOINTMENT_STATUS_LABEL,
  TREATMENT_STATUS_LABEL,
} from "@/lib/utils";
import type { AppointmentStatus, TreatmentStatus } from "@/lib/supabase/database.types";

const apptVariant: Record<AppointmentStatus, React.ComponentProps<typeof Badge>["variant"]> = {
  scheduled: "info",
  completed: "success",
  cancelled: "muted",
  missed: "destructive",
  rescheduled: "warning",
};

export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  return <Badge variant={apptVariant[status]}>{APPOINTMENT_STATUS_LABEL[status]}</Badge>;
}

const treatmentVariant: Record<
  TreatmentStatus,
  React.ComponentProps<typeof Badge>["variant"]
> = {
  active: "success",
  inactive: "muted",
  completed: "info",
  archived: "muted",
};

export function TreatmentStatusBadge({ status }: { status: TreatmentStatus }) {
  return <Badge variant={treatmentVariant[status]}>{TREATMENT_STATUS_LABEL[status]}</Badge>;
}
