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
import type { Exercise } from "@/lib/supabase/database.types";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function catLabel(id: string) {
  return id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function AddSessionDialog({
  patientId,
  library = [],
  diagnosis = null,
}: {
  patientId: string;
  library?: Exercise[];
  diagnosis?: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const { register, handleSubmit, reset, getValues, setValue, formState: { isSubmitting } } =
    useForm<SessionInput>({ defaultValues: { patient_id: patientId, session_date: todayIso() } });

  const guessed = React.useMemo(() => guessCategoryFromDiagnosis(diagnosis), [diagnosis]);
  const categories = React.useMemo(
    () => Array.from(new Set(library.map((e) => e.category).filter(Boolean))) as string[],
    [library]
  );
  const [cat, setCat] = React.useState<string>("all");
  const [q, setQ] = React.useState("");

  React.useEffect(() => {
    if (open) {
      reset({ patient_id: patientId, session_date: todayIso() });
      setCat(guessed && categories.includes(guessed) ? guessed : "all");
      setQ("");
    }
  }, [open, patientId, reset, guessed, categories]);

  const filteredExercises = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    return library
      .filter((e) => (cat === "all" ? true : e.category === cat))
      .filter((e) => (term ? e.name.toLowerCase().includes(term) : true))
      .slice(0, 12);
  }, [library, cat, q]);

  function append(field: keyof SessionInput, value: string) {
    const cur = (getValues(field) as string) || "";
    setValue(field, (cur ? `${cur}, ${value}` : value) as never, { shouldDirty: true });
  }

  function addExercise(ex: Exercise) {
    append("exercises_performed", ex.name);
    const dose = [ex.default_sets, ex.default_reps].every((v) => v == null)
      ? null
      : `${ex.name}: ${ex.default_sets ?? "-"}x${ex.default_reps ?? "-"}`;
    if (dose) append("sets_reps", dose);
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
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Record treatment session</DialogTitle>
          <DialogDescription>
            A new session is appended to this patient&apos;s history. Previous records are
            never changed.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <input type="hidden" {...register("patient_id")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="session_date">Session date *</Label>
              <Input id="session_date" type="date" {...register("session_date", { required: true })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pain_score">Pain score (0–10)</Label>
              <Input id="pain_score" type="number" min={0} max={10} {...register("pain_score")} />
            </div>
          </div>

          {/* Smart quick-add exercises */}
          {library.length > 0 ? (
            <div className="rounded-xl border bg-secondary/30 p-3">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Sparkles className="h-4 w-4 text-primary" /> Quick-add exercises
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
              <div className="mt-2 flex flex-wrap gap-1.5">
                {filteredExercises.length === 0 ? (
                  <p className="py-2 text-xs text-muted-foreground">No exercises in this filter.</p>
                ) : (
                  filteredExercises.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => addExercise(ex)}
                      className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1 text-xs hover:bg-primary/10 hover:text-primary"
                    >
                      <Plus className="h-3 w-3" /> {ex.name}
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            {field("subjective", "Subjective (S)")}
            {field("objective", "Objective (O)")}
            {field("rom", "Range of motion (ROM)")}
            {field("muscle_strength", "Muscle strength")}
            {field("exercises_performed", "Exercises performed")}
            {field("sets_reps", "Sets & reps")}
            {field("manual_therapy", "Manual therapy")}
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
            {field("improvements", "Improvements")}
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
