"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Trash2, MapPin, Save, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { BodySilhouette, type BodyMark } from "./body-silhouette";
import { REGION_LABEL } from "@/lib/anatomy/data";
import {
  saveBodyMapAssessment,
  deleteBodyMapAssessment,
} from "@/lib/actions/body-maps";
import { formatDate } from "@/lib/utils";
import type {
  BodyMapAssessment,
  BodyMapPoint,
  BodyView,
  BodySide,
} from "@/lib/supabase/database.types";
import type { BodyRegion } from "@/lib/anatomy/types";

export interface AssessmentWithPoints extends BodyMapAssessment {
  points: BodyMapPoint[];
}

interface DraftPoint {
  region: BodyRegion;
  side: BodySide;
  view: BodyView;
  pos_x: number;
  pos_y: number;
  label: string;
  pain_score: number;
  pain_type: string;
  note: string;
}

const PAIN_TYPES = [
  "Activity-related",
  "Constant",
  "Intermittent",
  "Night pain",
  "Stiffness",
  "Numbness / tingling",
];

function severityVariant(score?: number | null): "success" | "warning" | "destructive" {
  if (score != null && score >= 7) return "destructive";
  if (score != null && score >= 4) return "warning";
  return "success";
}

export function PatientBodyMap({
  patientId,
  assessments,
}: {
  patientId: string;
  assessments: AssessmentWithPoints[];
}) {
  const [view, setView] = useState<BodyView>("front");
  const [draft, setDraft] = useState<DraftPoint[]>([]);
  const [summary, setSummary] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const draftMarks: BodyMark[] = useMemo(
    () =>
      draft.map((d) => ({
        region: d.region,
        side: d.side,
        view: d.view,
        pos_x: d.pos_x,
        pos_y: d.pos_y,
        painScore: d.pain_score,
      })),
    [draft]
  );

  const addPoint = (p: {
    region: BodyRegion;
    side: BodySide;
    pos_x: number;
    pos_y: number;
    label: string;
  }) => {
    setDraft((prev) => [
      ...prev,
      { ...p, view, pain_score: 5, pain_type: PAIN_TYPES[0], note: "" },
    ]);
  };

  const updatePoint = (i: number, patch: Partial<DraftPoint>) =>
    setDraft((prev) => prev.map((d, idx) => (idx === i ? { ...d, ...patch } : d)));

  const removePoint = (i: number) =>
    setDraft((prev) => prev.filter((_, idx) => idx !== i));

  const save = () => {
    if (draft.length === 0) {
      toast.error("Mark at least one region first.");
      return;
    }
    startTransition(async () => {
      const res = await saveBodyMapAssessment(patientId, {
        summary: summary.trim() || null,
        points: draft.map((d) => ({
          region: d.region,
          side: d.side,
          body_view: d.view,
          pain_score: d.pain_score,
          pain_type: d.pain_type,
          note: d.note.trim() || null,
          pos_x: d.pos_x,
          pos_y: d.pos_y,
        })),
      });
      if (res.ok) {
        toast.success("Body map assessment saved.");
        setDraft([]);
        setSummary("");
      } else {
        toast.error(res.error ?? "Could not save.");
      }
    });
  };

  const remove = (id: string) => {
    startTransition(async () => {
      const res = await deleteBodyMapAssessment(id, patientId);
      if (res.ok) toast.success("Assessment deleted.");
      else toast.error(res.error ?? "Could not delete.");
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        {/* Chart */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-primary" /> New assessment
            </CardTitle>
            <div className="flex rounded-full border border-border p-0.5">
              {(["front", "back"] as BodyView[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`rounded-full px-3 py-1 text-xs capitalize transition-colors ${
                    view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <div className="mx-auto max-h-[60vh] w-full max-w-[16rem]">
              <BodySilhouette
                view={view}
                interactive
                marks={draftMarks}
                onPick={addPoint}
              />
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Tap a region to mark it. Switch Front / Back for each side.
            </p>
          </CardContent>
        </Card>

        {/* Marked points editor */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Marked regions{draft.length ? ` (${draft.length})` : ""}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {draft.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No regions marked yet. Tap the body chart to add one.
              </p>
            ) : (
              draft.map((d, i) => (
                <div key={i} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">
                      {d.label}
                      <span className="ml-1 text-xs text-muted-foreground">
                        ({d.side}, {d.view})
                      </span>
                    </p>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove region"
                      onClick={() => removePoint(i)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <label className="flex-1">
                      <span className="text-xs text-muted-foreground">
                        Pain: <b>{d.pain_score}/10</b>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={10}
                        value={d.pain_score}
                        onChange={(e) => updatePoint(i, { pain_score: Number(e.target.value) })}
                        className="mt-1 w-full accent-[hsl(var(--primary))]"
                        aria-label="Pain severity 0 to 10"
                      />
                    </label>
                    <select
                      value={d.pain_type}
                      onChange={(e) => updatePoint(i, { pain_type: e.target.value })}
                      className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                      aria-label="Pain type"
                    >
                      {PAIN_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Textarea
                    value={d.note}
                    onChange={(e) => updatePoint(i, { note: e.target.value })}
                    placeholder="Notes (e.g. pain while climbing stairs)"
                    rows={2}
                    className="mt-2"
                  />
                </div>
              ))
            )}

            <Separator />
            <Textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Overall assessment summary (optional)"
              rows={2}
            />
            <div className="flex items-center justify-between">
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
              >
                <Link href={`/admin/anatomy${draft[0] ? `?region=${draft[0].region}` : ""}`}>
                  Open in Anatomy Explorer <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </Button>
              <Button onClick={save} disabled={pending || draft.length === 0}>
                <Save className="h-4 w-4" /> {pending ? "Saving…" : "Save assessment"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* History */}
      <div>
        <h3 className="mb-3 text-sm font-semibold text-muted-foreground">
          Assessment history
        </h3>
        {assessments.length === 0 ? (
          <EmptyState icon={MapPin} title="No body-map assessments yet" />
        ) : (
          <div className="space-y-3">
            {assessments.map((a) => (
              <Card key={a.id} className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{formatDate(a.assessment_date)}</p>
                    {a.summary ? (
                      <p className="mt-0.5 text-sm text-muted-foreground">{a.summary}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {a.points.map((p) => (
                        <Badge key={p.id} variant={severityVariant(p.pain_score)}>
                          {REGION_LABEL[p.region as BodyRegion] ?? p.region}
                          {p.side !== "central" ? ` ${p.side === "left" ? "(L)" : "(R)"}` : ""}
                          {p.pain_score != null ? ` · ${p.pain_score}/10` : ""}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete assessment"
                    onClick={() => setConfirmDelete(a.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete != null}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Delete assessment?"
        description="This permanently removes this dated body-map assessment."
        confirmLabel="Delete"
        destructive
        loading={pending}
        onConfirm={() => {
          if (confirmDelete) remove(confirmDelete);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}
