"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import { Trash2, MapPin, Save, Eye, Plus, RotateCcw, ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { BodySilhouette } from "./body-silhouette";
import { REGION_LABEL } from "@/lib/anatomy/data";
import { CONDITION_BY_ID, PAIN_QUALITIES, generateSummary } from "@/lib/anatomy/conditions";
import { ConditionSelect } from "./condition-select";
import {
  saveAffectedStructures,
  deleteBodyMapAssessment,
} from "@/lib/actions/body-maps";
import { formatDate } from "@/lib/utils";
import type { ResolvedStructure } from "@/lib/anatomy/match";
import type { AnatomyLayer, BodyRegion, StructureKind } from "@/lib/anatomy/types";
import type {
  BodyMapAssessment,
  BodyMapPoint,
} from "@/lib/supabase/database.types";

const AnatomyCanvas = dynamic(
  () => import("./anatomy-canvas").then((m) => m.AnatomyCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Loading 3D model…
      </div>
    ),
  }
);

export interface AssessmentWithPoints extends BodyMapAssessment {
  points: BodyMapPoint[];
}

interface Draft {
  id: string;
  name: string;
  region: BodyRegion | null;
  kind: StructureKind;
  side: "left" | "right" | "central";
  pain: number;
  condition: string; // condition id
  quality: string; // pain quality
}

function severityVariant(score?: number | null): "success" | "warning" | "destructive" {
  if (score != null && score >= 7) return "destructive";
  if (score != null && score >= 4) return "warning";
  return "success";
}

const KIND_COLOR: Record<StructureKind, string> = {
  muscle: "#f59e0b",
  bone: "#1d4ed8",
  joint: "#9333ea",
};

export function PatientBodyMap({
  patientId,
  assessments,
}: {
  patientId: string;
  assessments: AssessmentWithPoints[];
}) {
  const [draft, setDraft] = useState<Draft[]>([]);
  const [summary, setSummary] = useState("");
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [expandedHist, setExpandedHist] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [preset, setPreset] = useState<"muscles" | "skeleton" | "joints" | "all">("all");
  const [pending, startTransition] = useTransition();

  const kindVisible = (kind: StructureKind) =>
    preset === "all"
      ? true
      : kind === "muscle"
      ? preset === "muscles"
      : kind === "bone"
      ? preset === "skeleton"
      : preset === "joints";

  const layers: Record<AnatomyLayer, boolean> = {
    muscles: preset === "muscles" || preset === "all",
    skeleton: preset === "skeleton" || preset === "all",
    joints: preset === "joints" || preset === "all",
    skin: false,
  };

  // id → resolved structure (name/region), populated when the model loads.
  const structMap = useRef<Map<string, ResolvedStructure>>(new Map());

  const viewing = viewingId ? assessments.find((a) => a.id === viewingId) ?? null : null;

  // What's highlighted on the model: a past assessment's structures, or the draft.
  const highlightIds = viewing
    ? viewing.points.map((p) => p.structure_id).filter((x): x is string => !!x)
    : draft.map((d) => d.id);
  const highlightRegions = (
    viewing
      ? viewing.points.map((p) => p.region)
      : draft.map((d) => d.region)
  ).filter((r): r is BodyRegion => !!r);

  const addStructure = (id: string) => {
    if (viewing) return; // viewing a saved assessment is read-only
    const s = structMap.current.get(id);
    setDraft((prev) =>
      // Click an already-marked structure to toggle it OFF (deselect).
      prev.some((d) => d.id === id)
        ? prev.filter((d) => d.id !== id)
        : [
            ...prev,
            {
              id,
              name: s?.name ?? id,
              region: s?.region ?? null,
              kind: s?.kind ?? "muscle",
              side: s?.side ?? "central",
              pain: 5,
              condition: "",
              quality: "",
            },
          ]
    );
  };

  const patch = (id: string, p: Partial<Draft>) =>
    setDraft((prev) => prev.map((d) => (d.id === id ? { ...d, ...p } : d)));
  const removeDraft = (id: string) => setDraft((prev) => prev.filter((d) => d.id !== id));

  // Live auto-generated assessment name from the draft.
  const autoName = useMemo(
    () =>
      generateSummary(
        draft.map((d) => ({
          structureName: d.name,
          conditionId: d.condition || null,
          pain: d.pain,
          quality: d.quality || null,
        }))
      ),
    [draft]
  );

  const save = () => {
    const items = draft.filter((d) => d.region);
    if (items.length === 0) {
      toast.error("Select at least one structure with a known region.");
      return;
    }
    startTransition(async () => {
      const res = await saveAffectedStructures(patientId, {
        summary: summary.trim() || null,
        items: items.map((d) => ({
          structure_id: d.id,
          structure_name: d.name,
          region: d.region as BodyRegion,
          side: d.side,
          pain_score: d.pain,
          pain_type: d.quality || null,
          condition: d.condition || null,
        })),
      });
      if (res.ok) {
        toast.success("Assessment saved.");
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
      if (res.ok) {
        toast.success("Assessment deleted.");
        if (viewingId === id) setViewingId(null);
      } else toast.error(res.error ?? "Could not delete.");
    });
  };

  // Callouts (name + condition + pain) for EVERY marked structure, shown
  // automatically — filtered to the structures the current layer is showing.
  const annotations = useMemo(() => {
    if (viewing) {
      return viewing.points
        .map((p) => {
          const id = p.structure_id;
          if (!id) return null;
          const kind = structMap.current.get(id)?.kind ?? "muscle";
          if (!kindVisible(kind)) return null;
          const cond = p.condition ? CONDITION_BY_ID[p.condition]?.name ?? p.condition : null;
          const subtitle =
            [cond, p.pain_score != null ? `${p.pain_score}/10` : null, p.pain_type || null]
              .filter(Boolean)
              .join(" · ") || null;
          return {
            id,
            title: p.structure_name ?? REGION_LABEL[p.region as BodyRegion] ?? p.region,
            subtitle,
            color: KIND_COLOR[kind] ?? "#1d4ed8",
          };
        })
        .filter((x): x is { id: string; title: string; subtitle: string | null; color: string } => !!x);
    }
    return draft
      .filter((d) => kindVisible(d.kind))
      .map((d) => {
        const cond = d.condition ? CONDITION_BY_ID[d.condition]?.name : null;
        const subtitle =
          [cond, `${d.pain}/10`, d.quality || null].filter(Boolean).join(" · ") || null;
        return { id: d.id, title: d.name, subtitle, color: KIND_COLOR[d.kind] ?? "#1d4ed8" };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewing, draft, preset]);

  const trend = useMemo(() => {
    return [...assessments].reverse().map((a) => {
      const scores = a.points.map((p) => p.pain_score).filter((s): s is number => s != null);
      const avg = scores.length
        ? Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 10) / 10
        : null;
      return { date: formatDate(a.assessment_date), pain: avg };
    });
  }, [assessments]);

  return (
    <div className="flex flex-col gap-6">
      {viewing ? (
        <div className="order-2 lg:order-1">
          <Button className="w-full" onClick={() => setViewingId(null)}>
            <Plus className="h-4 w-4" /> New assessment
          </Button>
        </div>
      ) : null}

      <div className="order-3 grid gap-6 lg:order-2 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* 3D model */}
        <Card className="flex min-h-[55vh] min-w-0 flex-col overflow-hidden p-0">
          {/* Top bar: layer filter + reset (solid, never overlaps the model) */}
          <div className="flex items-center justify-between gap-2 border-b border-border px-2 py-1.5">
            <div className="flex gap-0.5 overflow-x-auto rounded-full border border-border p-0.5 text-xs [&::-webkit-scrollbar]:hidden">
              {(
                [
                  ["muscles", "Muscles"],
                  ["skeleton", "Bones"],
                  ["joints", "Joints"],
                  ["all", "All"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreset(id)}
                  className={`shrink-0 rounded-full px-2.5 py-1 transition-colors ${
                    preset === id ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setResetToken((t) => t + 1)}
              aria-label="Reset view"
              className="shrink-0 rounded-full border border-border p-1.5 hover:bg-accent"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="relative flex-1">
            <AnatomyCanvas
              view="front"
              resetToken={resetToken}
              visibleLayers={layers}
              xray={false}
              isolateStructureIds={null}
              selectedStructureId={null}
              highlightStructureIds={highlightIds}
              annotations={annotations}
              onAnnotationRemove={viewing ? undefined : removeDraft}
              onSelect={(id) => id && addStructure(id)}
              onLoaded={({ structures }) => {
                for (const s of structures) structMap.current.set(s.id, s);
              }}
              onError={() => {}}
              fallback={
                <div className="flex h-full items-center justify-center p-4">
                  <BodySilhouette
                    view="front"
                    highlightRegions={highlightRegions}
                    interactive={!viewing}
                    onPick={({ region, side, label }) =>
                      !viewing &&
                      setDraft((prev) =>
                        prev.some((d) => d.id === `region:${region}:${side}`)
                          ? prev.filter((d) => d.id !== `region:${region}:${side}`)
                          : [
                              ...prev,
                              {
                                id: `region:${region}:${side}`,
                                name: label,
                                region,
                                kind: "muscle",
                                side,
                                pain: 5,
                                condition: "",
                                quality: "",
                              },
                            ]
                      )
                    }
                    className="max-h-[48vh]"
                  />
                </div>
              }
            />
          </div>
        </Card>

        {/* Side panel: build (or view) */}
        <div className="space-y-3">
          {viewing ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Eye className="h-4 w-4 text-primary" /> Viewing · {formatDate(viewing.assessment_date)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {viewing.summary ? (
                  <p className="text-sm text-muted-foreground">{viewing.summary}</p>
                ) : null}
                {viewing.points.map((p) => {
                  const condName = p.condition
                    ? CONDITION_BY_ID[p.condition]?.name ?? p.condition
                    : null;
                  return (
                    <div
                      key={p.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-border p-2.5"
                    >
                      <div>
                        <p className="text-sm font-medium">
                          {p.structure_name ?? REGION_LABEL[p.region as BodyRegion] ?? p.region}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {condName ? <span className="text-foreground">{condName}</span> : null}
                          {condName ? " · " : ""}
                          {REGION_LABEL[p.region as BodyRegion] ?? p.region}
                          {p.pain_type ? ` · ${p.pain_type.toLowerCase()}` : ""}
                        </p>
                      </div>
                      {p.pain_score != null ? (
                        <Badge variant={severityVariant(p.pain_score)}>{p.pain_score}/10</Badge>
                      ) : null}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Marked structures{draft.length ? ` (${draft.length})` : ""}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {draft.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    Click a muscle or bone on the model to mark it.
                  </p>
                ) : (
                  draft.map((d) => (
                    <div key={d.id} className="space-y-2 rounded-lg border border-border p-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">{d.name}</p>
                        <button
                          type="button"
                          onClick={() => removeDraft(d.id)}
                          aria-label={`Remove ${d.name}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <ConditionSelect
                          kind={d.kind}
                          value={d.condition}
                          onChange={(id) => patch(d.id, { condition: id })}
                        />
                        <select
                          value={d.quality}
                          onChange={(e) => patch(d.id, { quality: e.target.value })}
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          aria-label="Pain quality"
                        >
                          <option value="">Pain type…</option>
                          {PAIN_QUALITIES.map((q) => (
                            <option key={q} value={q}>
                              {q}
                            </option>
                          ))}
                        </select>
                      </div>
                      <label className="block">
                        <span className="text-xs text-muted-foreground">
                          Pain: <b>{d.pain}/10</b>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={10}
                          value={d.pain}
                          onChange={(e) => patch(d.id, { pain: Number(e.target.value) })}
                          className="mt-1 w-full accent-[hsl(var(--primary))]"
                          aria-label={`Pain for ${d.name}`}
                        />
                      </label>
                    </div>
                  ))
                )}
                {draft.length ? (
                  <div className="rounded-lg bg-muted/50 p-2 text-xs">
                    <span className="font-medium text-muted-foreground">Assessment name: </span>
                    {autoName}
                  </div>
                ) : null}
                <Textarea
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Override the auto name (optional)"
                  rows={2}
                />
                <Button className="w-full" onClick={save} disabled={pending || draft.length === 0}>
                  <Save className="h-4 w-4" /> {pending ? "Saving…" : "Save assessment"}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Recovery trend */}
      {trend.length >= 2 ? (
        <Card className="order-4 lg:order-3">
          <CardHeader>
            <CardTitle className="text-base">Pain trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip
                    contentStyle={{
                      fontSize: 12,
                      borderRadius: 8,
                      border: "1px solid hsl(var(--border))",
                      background: "hsl(var(--card))",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="pain"
                    name="Avg pain"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* History — click to replay in 3D */}
      <div className="order-1 lg:order-4">
        <h3 className="mb-3 text-sm font-semibold text-muted-foreground">
          Assessment history {assessments.length ? `(${assessments.length})` : ""}
        </h3>
        {assessments.length === 0 ? (
          <EmptyState icon={MapPin} title="No assessments yet" />
        ) : (
          <div className="space-y-2">
            {assessments.map((a) => {
              const open = expandedHist === a.id;
              const n = a.points.length;
              const oneLiner =
                a.summary ||
                a.points
                  .slice(0, 3)
                  .map((p) => p.structure_name ?? REGION_LABEL[p.region as BodyRegion] ?? p.region)
                  .join(", ");
              return (
                <Card
                  key={a.id}
                  className={`overflow-hidden p-0 transition-colors ${
                    viewingId === a.id ? "border-primary ring-1 ring-primary/30" : ""
                  }`}
                >
                  {/* compact one-liner row */}
                  <div className="flex items-center gap-1.5 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setViewingId(a.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="flex items-center gap-1.5 text-sm font-medium">
                        {formatDate(a.assessment_date)}
                        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {n} area{n > 1 ? "s" : ""}
                        </span>
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{oneLiner}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedHist(open ? null : a.id)}
                      aria-label={open ? "Show less" : "Show more"}
                      className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-accent"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
                      />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete assessment"
                      onClick={() => setConfirmDelete(a.id)}
                      className="shrink-0 rounded-md p-1 hover:bg-accent"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </button>
                  </div>
                  {/* expanded details */}
                  {open ? (
                    <div className="flex flex-wrap gap-1.5 border-t border-border bg-muted/30 px-3 py-2">
                      {a.points.map((p) => {
                        const cond = p.condition
                          ? CONDITION_BY_ID[p.condition]?.name ?? p.condition
                          : null;
                        return (
                          <Badge key={p.id} variant={severityVariant(p.pain_score)}>
                            {p.structure_name ?? REGION_LABEL[p.region as BodyRegion] ?? p.region}
                            {cond ? ` · ${cond}` : ""}
                            {p.pain_score != null ? ` · ${p.pain_score}/10` : ""}
                          </Badge>
                        );
                      })}
                    </div>
                  ) : null}
                </Card>
              );
            })}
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
