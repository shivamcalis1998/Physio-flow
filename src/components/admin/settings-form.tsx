"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { createClient } from "@/lib/supabase/client";
import { updatePracticeSettings, type SettingsInput } from "@/lib/actions/settings";
import type { PracticeSettings } from "@/lib/supabase/database.types";

export function SettingsForm({ settings }: { settings: PracticeSettings | null }) {
  const router = useRouter();
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<SettingsInput>({
    defaultValues: {
      therapist_name: settings?.therapist_name ?? "",
      qualifications: settings?.qualifications ?? "",
      clinic_name: settings?.clinic_name ?? "",
      clinic_address: settings?.clinic_address ?? "",
      contact_phone: settings?.contact_phone ?? "",
      contact_email: settings?.contact_email ?? "",
      working_hours_note:
        (settings?.working_hours as { note?: string } | null)?.note ?? "",
      default_appointment_mins: settings?.default_appointment_mins ?? 45,
    },
  });

  async function onSubmit(values: SettingsInput) {
    const res = await updatePracticeSettings(values);
    if (!res.ok) {
      toast.error(res.error ?? "Could not save");
      return;
    }
    toast.success("Settings saved");
    router.refresh();
  }

  // --- password change (client, Supabase auth) ---
  const [pw, setPw] = React.useState("");
  const [pw2, setPw2] = React.useState("");
  const [pwBusy, setPwBusy] = React.useState(false);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return toast.error("Password must be at least 8 characters");
    if (pw !== pw2) return toast.error("Passwords do not match");
    setPwBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: pw });
    setPwBusy(false);
    if (error) return toast.error(error.message);
    setPw("");
    setPw2("");
    toast.success("Password updated");
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit(onSubmit)}>
        <Card>
          <CardHeader>
            <CardTitle>Practice profile</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="therapist_name">Physiotherapist name *</Label>
              <Input id="therapist_name" {...register("therapist_name", { required: true })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qualifications">Qualifications</Label>
              <Input id="qualifications" placeholder="e.g. BPT, MPT (Ortho)" {...register("qualifications")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clinic_name">Clinic / practice name *</Label>
              <Input id="clinic_name" {...register("clinic_name", { required: true })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="default_appointment_mins">Default appointment (minutes)</Label>
              <Input
                id="default_appointment_mins"
                type="number"
                min={5}
                max={240}
                step={5}
                {...register("default_appointment_mins")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact_phone">Contact phone</Label>
              <Input id="contact_phone" {...register("contact_phone")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact_email">Contact email</Label>
              <Input id="contact_email" type="email" {...register("contact_email")} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="clinic_address">Clinic address</Label>
              <Textarea id="clinic_address" rows={2} {...register("clinic_address")} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="working_hours_note">Working hours</Label>
              <Textarea
                id="working_hours_note"
                rows={2}
                placeholder="e.g. Mon–Sat, 9:00 AM – 7:00 PM"
                {...register("working_hours_note")}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save changes
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="new-pw">New password</Label>
              <Input id="new-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-pw2">Confirm</Label>
              <Input id="new-pw2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" variant="outline" disabled={pwBusy}>
                {pwBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Update password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
