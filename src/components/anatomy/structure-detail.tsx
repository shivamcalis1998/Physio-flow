"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Dumbbell, ExternalLink, Info, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  exercisesForStructure,
  exercisesForName,
  type ResolvedStructure,
} from "@/lib/anatomy/match";
import { REGION_LABEL } from "@/lib/anatomy/data";
import { addExercisesToActiveProgram } from "@/lib/actions/anatomy";
import type { AnatomyStructure, StructureKind } from "@/lib/anatomy/types";
import type { Exercise } from "@/lib/supabase/database.types";

/** Patient being treated, if the Explorer was opened from a patient. */
export interface AnatomyPatientContext {
  id: string;
  name: string;
}

function Field({ label, value }: { label: string; value?: React.ReactNode }) {
  if (!value) return null;
  return (
    <div className="py-1.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 text-sm">{value}</p>
    </div>
  );
}

function List({ label, items }: { label: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="py-1.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {items.map((it) => (
          <li key={it}>
            <Badge variant="secondary" className="font-normal">
              {it}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

const KIND_LABEL: Record<StructureKind, string> = {
  muscle: "Muscle",
  bone: "Bone",
  joint: "Joint",
};

/** Shared related-exercises list + detail dialog. */
function RelatedExercises({
  exercises,
  patient,
}: {
  exercises: Exercise[];
  patient?: AnatomyPatientContext | null;
}) {
  const [open, setOpen] = useState<Exercise | null>(null);
  const [pending, startTransition] = useTransition();

  const addToProgram = () => {
    if (!patient || exercises.length === 0) return;
    startTransition(async () => {
      const res = await addExercisesToActiveProgram(
        patient.id,
        exercises.map((e) => e.id)
      );
      if (res.ok) {
        toast.success(
          res.data?.added
            ? `Added ${res.data.added} exercise${res.data.added > 1 ? "s" : ""} to ${patient.name}'s program.`
            : `Already in ${patient.name}'s program.`
        );
      } else {
        toast.error(res.error ?? "Could not add exercises.");
      }
    });
  };

  return (
    <>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Dumbbell className="h-4 w-4 text-primary" />
          <p className="text-sm font-medium">Related exercises</p>
        </div>
        {patient && exercises.length ? (
          <Button size="sm" onClick={addToProgram} disabled={pending}>
            <Plus className="h-3.5 w-3.5" />
            {pending ? "Adding…" : `Add to ${patient.name.split(" ")[0]}'s program`}
          </Button>
        ) : null}
      </div>
      {exercises.length ? (
        <ul className="mt-2 space-y-1.5">
          {exercises.map((ex) => (
            <li key={ex.id}>
              <button
                type="button"
                onClick={() => setOpen(ex)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
              >
                <span className="truncate">{ex.name}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {ex.difficulty ? (
                    <Badge variant="secondary" className="font-normal capitalize">
                      {ex.difficulty}
                    </Badge>
                  ) : null}
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          No matching exercises in your library yet.
        </p>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-lg">
          {open ? (
            <>
              <DialogHeader>
                <DialogTitle>{open.name}</DialogTitle>
              </DialogHeader>
              <div className="max-h-[60vh] space-y-1 overflow-y-auto">
                <div className="flex flex-wrap gap-1.5">
                  {open.category ? <Badge variant="outline">{open.category}</Badge> : null}
                  {open.difficulty ? (
                    <Badge variant="secondary" className="capitalize">
                      {open.difficulty}
                    </Badge>
                  ) : null}
                </div>
                <Field label="Target muscles" value={open.target_muscles} />
                <Field label="Description" value={open.description} />
                <Field label="Starting position" value={open.starting_position} />
                <Field label="Instructions" value={open.instructions} />
                <Field
                  label="Dosage"
                  value={
                    [
                      open.default_sets ? `${open.default_sets} sets` : null,
                      open.default_reps ? `${open.default_reps} reps` : null,
                      open.default_duration,
                      open.default_frequency,
                    ]
                      .filter(Boolean)
                      .join(" · ") || undefined
                  }
                />
                <Field label="Precautions" value={open.precautions} />
              </div>
              <div className="flex justify-end">
                <Button asChild variant="outline" size="sm">
                  <a href="/admin/exercises">
                    Open in Exercise Library <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Header({
  kind,
  region,
  name,
  common,
}: {
  kind: StructureKind;
  region: string;
  name: string;
  common?: string;
}) {
  return (
    <>
      <Badge variant="outline" className="mb-1.5">
        {KIND_LABEL[kind]}
        {region ? ` · ${region}` : ""}
      </Badge>
      <h3 className="font-display text-lg font-semibold leading-tight">{name}</h3>
      {common ? <p className="text-sm text-muted-foreground">{common}</p> : null}
    </>
  );
}

/** Rich detail for a curated structure. */
export function StructureDetail({
  structure,
  library,
  patient,
}: {
  structure: AnatomyStructure;
  library: Exercise[];
  patient?: AnatomyPatientContext | null;
}) {
  const related = useMemo(() => {
    const matches = exercisesForStructure(structure, library).slice(0, 12);
    const byId = new Map(library.map((e) => [e.id, e]));
    return matches.map((m) => byId.get(m.id)).filter(Boolean) as Exercise[];
  }, [structure, library]);

  return (
    <div className="flex h-full flex-col">
      <Header
        kind={structure.kind}
        region={REGION_LABEL[structure.region]}
        name={structure.name}
        common={structure.commonName}
      />
      <Separator className="my-3" />
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {structure.kind === "muscle" ? (
          <>
            <Field label="Muscle group" value={structure.muscleGroup} />
            <List label="Components" items={structure.components} />
            <List label="Actions" items={structure.actions} />
            <Field label="Origin" value={structure.origin} />
            <Field label="Insertion" value={structure.insertion} />
            <Field label="Innervation" value={structure.innervation} />
            <List label="Related movements" items={structure.relatedMovements} />
          </>
        ) : null}
        {structure.kind === "bone" ? (
          <>
            <Field label="Classification" value={structure.classification} />
            <Field label="Location" value={structure.location} />
            <List label="Articulations" items={structure.articulations} />
            <Field label="Clinical notes" value={structure.clinicalNotes} />
          </>
        ) : null}
        {structure.kind === "joint" ? (
          <>
            <Field label="Type" value={structure.jointType} />
            <List label="Articulating structures" items={structure.articulatingStructures} />
            <List label="Movements" items={structure.movements} />
            <Field label="Range of motion (reference)" value={structure.romReference} />
            <List label="Related muscles" items={structure.relatedMuscles} />
          </>
        ) : null}
        {structure.fma ? (
          <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
            <Info className="h-3 w-3" /> FMA {structure.fma} · educational reference
          </p>
        ) : null}
        <Separator className="my-3" />
        <RelatedExercises exercises={related} patient={patient} />
      </div>
    </div>
  );
}

/** Lightweight detail for an auto-derived structure (from the 3D atlas). */
export function BasicStructureDetail({
  resolved,
  library,
  patient,
}: {
  resolved: ResolvedStructure;
  library: Exercise[];
  patient?: AnatomyPatientContext | null;
}) {
  const regionLabel = resolved.region ? REGION_LABEL[resolved.region] : "";
  const related = useMemo(() => {
    const matches = exercisesForName(resolved.name, regionLabel || null, library);
    const byId = new Map(library.map((e) => [e.id, e]));
    return matches.map((m) => byId.get(m.id)).filter(Boolean) as Exercise[];
  }, [resolved.name, regionLabel, library]);

  return (
    <div className="flex h-full flex-col">
      <Header kind={resolved.kind} region={regionLabel} name={resolved.name} />
      <Separator className="my-3" />
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          From the Z-Anatomy atlas. Select it on the model to highlight, isolate or
          zoom in. Detailed origin/insertion notes are available for the key
          physiotherapy structures.
        </p>
        <Separator className="my-3" />
        <RelatedExercises exercises={related} patient={patient} />
      </div>
    </div>
  );
}
