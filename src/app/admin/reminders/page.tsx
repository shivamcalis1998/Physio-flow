import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { RemindersManager } from "@/components/admin/reminders-manager";
import type { Reminder } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

export default async function RemindersPage() {
  const supabase = createClient();
  const [{ data: reminders }, { data: patients }] = await Promise.all([
    supabase
      .from("reminders")
      .select("*")
      .order("due_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("patients")
      .select("id, full_name")
      .neq("treatment_status", "archived")
      .order("full_name"),
  ]);

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Reminders"
        description="Follow-ups, reassessments and documentation to stay on top of."
      />
      <RemindersManager
        reminders={(reminders as Reminder[]) ?? []}
        patients={(patients as { id: string; full_name: string }[]) ?? []}
      />
    </div>
  );
}
