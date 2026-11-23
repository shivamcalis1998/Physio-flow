import { Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDate } from "@/lib/utils";
import type { TreatmentSession } from "@/lib/supabase/database.types";

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-sm">{value}</dd>
    </div>
  );
}

export function SessionTimeline({ sessions }: { sessions: TreatmentSession[] }) {
  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No sessions recorded yet"
        description="Add the first treatment session to start building this patient's history."
      />
    );
  }

  return (
    <ol className="space-y-4">
      {sessions.map((s) => (
        <li key={s.id} className="relative rounded-xl border bg-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="default">Session #{s.session_number ?? "—"}</Badge>
              <span className="text-sm font-medium">{formatDate(s.session_date)}</span>
            </div>
            {s.pain_score != null ? (
              <Badge variant={s.pain_score >= 7 ? "destructive" : s.pain_score >= 4 ? "warning" : "success"}>
                Pain {s.pain_score}/10
              </Badge>
            ) : null}
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label="Subjective" value={s.subjective} />
            <Detail label="Objective" value={s.objective} />
            <Detail label="ROM" value={s.rom} />
            <Detail label="Muscle strength" value={s.muscle_strength} />
            <Detail label="Exercises performed" value={s.exercises_performed} />
            <Detail label="Sets & reps" value={s.sets_reps} />
            <Detail label="Manual therapy" value={s.manual_therapy} />
            <Detail label="Modalities" value={s.modalities} />
            <Detail label="Patient response" value={s.patient_response} />
            <Detail label="Observations" value={s.observations} />
            <Detail label="Improvements" value={s.improvements} />
            <Detail label="Next-session plan" value={s.next_plan} />
          </dl>
        </li>
      ))}
    </ol>
  );
}
