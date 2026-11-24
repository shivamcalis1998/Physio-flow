import Link from "next/link";
import { Dumbbell, Info } from "lucide-react";
import { requirePatient } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ConditionBody } from "@/components/portal/condition-body";
import { REGION_LABEL } from "@/lib/anatomy/data";
import type { BodyMark } from "@/components/anatomy/body-silhouette";
import type { BodyRegion } from "@/lib/anatomy/types";
import type { BodyMapPoint, BodySide, BodyView } from "@/lib/supabase/database.types";

export const dynamic = "force-dynamic";

function severityLabel(score: number | null): string {
  if (score == null) return "";
  if (score >= 7) return "severe";
  if (score >= 4) return "moderate";
  return "mild";
}

export default async function ConditionPage() {
  const { patient } = await requirePatient();
  const supabase = createClient();

  const { data: assessments } = await supabase
    .from("body_map_assessments")
    .select("*, points:body_map_points(*)")
    .eq("patient_id", patient.id)
    .order("assessment_date", { ascending: false })
    .limit(1);

  const latest = (assessments as unknown as { points: BodyMapPoint[] }[] | null)?.[0];
  const points = latest?.points ?? [];
  const marks: BodyMark[] = points.map((p) => ({
    region: p.region as BodyRegion,
    side: p.side as BodySide,
    view: p.body_view as BodyView,
    pos_x: p.pos_x ?? 0.5,
    pos_y: p.pos_y ?? 0.5,
    painScore: p.pain_score,
  }));

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="My Condition"
        description="A simple picture of what we're treating and where."
      />

      {patient.diagnosis || patient.main_complaint ? (
        <Card>
          <CardContent className="space-y-2 pt-6">
            {patient.diagnosis ? (
              <p className="text-sm">
                <span className="font-medium">Diagnosis:</span> {patient.diagnosis}
              </p>
            ) : null}
            {patient.main_complaint ? (
              <p className="text-sm text-muted-foreground">{patient.main_complaint}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {marks.length ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Affected areas</CardTitle>
            </CardHeader>
            <CardContent>
              <ConditionBody marks={marks} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">What we're working on</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {points.map((p) => (
                <div
                  key={p.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {REGION_LABEL[p.region as BodyRegion] ?? p.region}
                      {p.side !== "central" ? ` (${p.side === "left" ? "left" : "right"})` : ""}
                    </p>
                    {p.note ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">{p.note}</p>
                    ) : null}
                  </div>
                  {p.pain_score != null ? (
                    <Badge
                      variant={
                        p.pain_score >= 7 ? "destructive" : p.pain_score >= 4 ? "warning" : "success"
                      }
                    >
                      {p.pain_score}/10 {severityLabel(p.pain_score)}
                    </Badge>
                  ) : null}
                </div>
              ))}
              <p className="flex items-start gap-1.5 pt-1 text-[11px] text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                This is a guide from your physiotherapist, not a diagnosis you should
                self-interpret. Ask at your next visit if anything is unclear.
              </p>
              <Button asChild className="mt-2 w-full">
                <Link href="/portal/exercises">
                  <Dumbbell className="h-4 w-4" /> See my exercises
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : (
        <EmptyState
          icon={Info}
          title="No assessment yet"
          description="Your physiotherapist hasn't recorded a body-map assessment yet. It'll appear here once they do."
        />
      )}
    </div>
  );
}
