import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Practice } from "@/lib/pdf/documents";
import type { PracticeSettings } from "@/lib/supabase/database.types";

export async function getPracticeInfo(): Promise<Practice> {
  const supabase = createClient();
  const { data } = await supabase.from("practice_settings").select("*").maybeSingle();
  const s = data as PracticeSettings | null;
  return {
    clinic_name:
      s?.clinic_name ?? process.env.NEXT_PUBLIC_PRACTICE_NAME ?? "PhysioFlow Physiotherapy",
    therapist_name:
      s?.therapist_name ?? process.env.NEXT_PUBLIC_PRACTICE_THERAPIST ?? "Khushboo",
    qualifications: s?.qualifications ?? null,
    clinic_address: s?.clinic_address ?? null,
    contact_phone: s?.contact_phone ?? null,
    contact_email: s?.contact_email ?? null,
  };
}
