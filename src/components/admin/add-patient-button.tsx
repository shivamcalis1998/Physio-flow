"use client";

import { Plus } from "lucide-react";
import { PatientFormDialog } from "./patient-form";
import { DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function AddPatientButton({
  label = "Add patient",
  variant = "default",
}: {
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  return (
    <PatientFormDialog
      trigger={
        <DialogTrigger asChild>
          <Button variant={variant}>
            <Plus className="h-4 w-4" /> {label}
          </Button>
        </DialogTrigger>
      }
    />
  );
}
