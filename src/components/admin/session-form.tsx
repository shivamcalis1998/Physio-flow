"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Loader2, Plus, Sparkles, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { addTreatmentSession } from "@/lib/actions/sessions";
import { guessCategoryFromDiagnosis, COMMON_MODALITIES } from "@/lib/utils";
import type { SessionInput } from "@/lib/validation/session";
import type { Exercise, TreatmentSession } from "@/lib/supabase/database.types";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function catLabel(id: string) {
  return id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** The fields carried forward from the previous session ("same as last day"). */
export type CarrySession = Pick<
  TreatmentSession,
  | "pain_score"
  | "rom"
  | "muscle_strength"
  | "exercises_performed"
  | "sets_reps"
  | "modalities"
  | "patient_response"
  | "observations"
  | "next_plan"
>;

/** Dose line for the "Sets & reps" box, e.g. "Quad Sets: 3×10" (or null). */
function doseLine(ex: Exercise): string | null {
  if (ex.default_sets == null && ex.default_reps == null) return null;
  return `${ex.name}: ${ex.default_sets ?? "-"}×${ex.default_reps ?? "-"}`;
}

export function AddSessionDialog({
  patientId,
  library = [],
  diagnosis = null,
  lastSession = null,
}: {
  patientId: string;
  library?: Exercise[];
  diagnosis?: string | null;
  /** Most recent session — new sessions start as a copy of it (editable). */
  lastSession?: CarrySession | null;
}) {
  const router = useRouter();
  const { register, handleSubmit, reset, getValues, setValue, watch, formState: { isSubmitting } } =
    useForm<SessionInput>({ defaultValues: { patient_id: patientId, session_date: todayIso() } });

  const [open, setOpen] = React.useState(false);
  const [checked, setChecked] = React.useState<Set<string>>(new Set());
  const [sameAsLast, setSameAsLast] = React.useState(false);

  const carryFields: (keyof SessionInput)[] = [
    "rom",
    "muscle_strength",
    "exercises_performed",
    "sets_reps",
    "modalities",
    "patient_response",
    "observations",
    "next_plan",
  ];

  function toggleSameAsLast(on: boolean) {
    setSameAsLast(on);
    if (on && lastSession) {
      setValue("pain_score", (lastSession.pain_score ?? undefined) as never, { shouldDirty: true });
      setValue("rom", (lastSession.rom ?? "") as never, { shouldDirty: true });
      setValue("muscle_strength", (lastSession.muscle_strength ?? "") as never, { shouldDirty: true });
      setValue("exercises_performed", (lastSession.exercises_performed ?? "") as never, { shouldDirty: true });
      setValue("sets_reps", (lastSession.sets_reps ?? "") as never, { shouldDirty: true });
      setValue("modalities", (lastSession.modalities ?? "") as never, { shouldDirty: true });
      setValue("patient_response", (lastSession.patient_response ?? "") as never, { shouldDirty: true });
      setValue("observations", (lastSession.observations ?? "") as never, { shouldDirty: true });
      setValue("next_plan", (lastSession.next_plan ?? "") as never, { shouldDirty: true });
    } else {
      for (const f of carryFields) setValue(f, "" as never, { shouldDirty: true });
      setValue("pain_score", undefined as never, { shouldDirty: true });
      setChecked(new Set());
    }
  }

  const guessed = React.useMemo(() => guessCategoryFromDiagnosis(diagnosis), [diagnosis]);
  const categories = React.useMemo(
    () => Array.from(new Set(library.map((e) => e.category).filter(Boolean))) as string[],
    [library]
  );
  const [cat, setCat] = React.useState<string>("all");
  const [q, setQ] = React.useState("");

  React.useEffect(() => {
    if (open) {
      // Start empty; "Same as last session" fills it on demand.
      reset({ patient_id: patientId, session_date: todayIso() });
      setChecked(new Set());
      setSameAsLast(false);
      setCat(guessed && categories.includes(guessed) ? guessed : "all");
      setQ("");
    }
  }, [open, patientId, reset, guessed, categories]);

  const filteredExercises = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    return library
      .filter((e) => (cat === "all" ? true : e.category === cat))
      .filter((e) => (term ? e.name.toLowerCase().includes(term) : true))
      .slice(0, 24);
  }, [library, cat, q]);

  function append(field: keyof SessionInput, value: string) {
    const cur = (getValues(field) as string) || "";
    setValue(field, (cur ? `${cur}, ${value}` : value) as never, { shouldDirty: true });
  }

  function toggleExercise(ex: Exercise) {
    const dose = doseLine(ex);
    const exLines = ((getValues("exercises_performed") as string) || "").split("\n").map((l) => l.trim());
    const srLines = ((getValues("sets_reps") as string) || "").split("\n").map((l) => l.trim());
    const isChecked = checked.has(ex.id);

    let nextEx: string[];
    let nextSr: string[];
    if (isChecked) {
      // Remove the exercise name and its dose line.
      nextEx = exLines.filter((l) => l && l !== ex.name);
      nextSr = srLines.filter((l) => l && !l.startsWith(`${ex.name}:`));
      setChecked((prev) => {
        const n = new Set(prev);
        n.delete(ex.id);
        return n;
      });
    } else {
      nextEx = [...exLines.filter(Boolean), ex.name];
      nextSr = dose ? [...srLines.filter(Boolean), dose] : srLines.filter(Boolean);
      setChecked((prev) => new Set(prev).add(ex.id));
    }
    setValue("exercises_performed", nextEx.join("\n") as never, { shouldDirty: true });
    setValue("sets_reps", nextSr.join("\n") as never, { shouldDirty: true });
  }

  async function onSubmit(values: SessionInput) {
    const res = await addTreatmentSession(values);
    if (!res.ok) {
      toast.error(res.error ?? "Could not save session");
      return;
    }
    toast.success("Session recorded");
    setOpen(false);
    router.refresh();
  }

  const field = (name: keyof SessionInput, label: string, rows = 2) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Textarea id={name} rows={rows} {...register(name)} />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> Add session
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record treatment session</DialogTitle>
          <DialogDescription>
            A new session is appended to this patient&apos;s history. Previous records are never
            changed.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <input type="hidden" {...register("patient_id")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Session date *</Label>
              <input type="hidden" {...register("session_date", { required: true })} />
              <DatePicker
                value={watch("session_date")}
                onChange={(v) => setValue("session_date", v, { shouldDirty: true })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pain_score">Pain score (0–10)</Label>
              <Input id="pain_score" type="number" min={0} max={10} {...register("pain_score")} />
            </div>
          </div>

          {/* Copy the previous session on demand */}
          {lastSession ? (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border bg-secondary/30 px-3 py-2 text-sm">
              <Checkbox checked={sameAsLast} onCheckedChange={(v) => toggleSameAsLast(v === true)} />
              <span className="font-medium">Same as last session</span>
              <span className="text-xs text-muted-foreground">
                — fills in the previous session; untick to clear. Edit anything after.
              </span>
            </label>
          ) : null}

          {/* Exercise checklist — filtered by the patient's type */}
          {library.length > 0 ? (
            <div className="rounded-xl border bg-secondary/30 p-3">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Sparkles className="h-4 w-4 text-primary" /> Exercises
                {guessed ? (
                  <span className="text-xs font-normal text-muted-foreground">
                    · suggested for {diagnosis}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select value={cat} onValueChange={setCat}>
                  <SelectTrigger className="sm:w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {catLabel(c)}
                        {c === guessed ? " ★" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search exercises…"
                    className="pl-9"
                  />
                </div>
              </div>
              <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1">
                {filteredExercises.length === 0 ? (
                  <p className="py-2 text-xs text-muted-foreground">No exercises in this filter.</p>
                ) : (
                  filteredExercises.map((ex) => (
                    <label
                      key={ex.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-card"
                    >
                      <Checkbox
                        checked={checked.has(ex.id)}
                        onCheckedChange={() => toggleExercise(ex)}
                      />
                      <span className="flex-1">{ex.name}</span>
                      {ex.default_sets != null || ex.default_reps != null ? (
                        <span className="text-xs text-muted-foreground">
                          {ex.default_sets ?? "-"}×{ex.default_reps ?? "-"}
                        </span>
                      ) : null}
                    </label>
                  ))
                )}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="exercises_performed">Exercises performed</Label>
              <Textarea
                id="exercises_performed"
                rows={4}
                placeholder="Tick exercises above, or type your own — one per line."
                {...register("exercises_performed")}
              />
            </div>
            {field("sets_reps", "Sets & reps")}
            {field("rom", "Range of motion (ROM)")}
            {field("muscle_strength", "Muscle strength")}
            <div className="space-y-1.5">
              <Label htmlFor="modalities">Electrotherapy / modalities</Label>
              <Textarea id="modalities" rows={2} {...register("modalities")} />
              <div className="flex flex-wrap gap-1.5">
                {COMMON_MODALITIES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => append("modalities", m)}
                    className="rounded-full border bg-card px-2 py-0.5 text-xs hover:bg-primary/10 hover:text-primary"
                  >
                    + {m}
                  </button>
                ))}
              </div>
            </div>
            {field("patient_response", "Patient response")}
            {field("observations", "Clinical observations")}
            {field("next_plan", "Next-session plan")}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save session
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
