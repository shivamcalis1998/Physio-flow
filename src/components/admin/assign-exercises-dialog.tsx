"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Search, X, Dumbbell } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { createExercisePlan } from "@/lib/actions/exercise-plans";
import type { Exercise } from "@/lib/supabase/database.types";

interface SelectedItem {
  exercise_id: string;
  name: string;
  sets: string;
  reps: string;
  duration: string;
  frequency: string;
  instructions: string;
}

export function AssignExercisesDialog({
  patientId,
  library,
}: {
  patientId: string;
  library: Exercise[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("Home exercise program");
  const [notes, setNotes] = React.useState("");
  const [startDate, setStartDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = React.useState("");
  const [publish, setPublish] = React.useState(true);
  const [q, setQ] = React.useState("");
  const [selected, setSelected] = React.useState<SelectedItem[]>([]);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setSelected([]);
      setQ("");
      setTitle("Home exercise program");
      setNotes("");
    }
  }, [open]);

  const filtered = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    const chosen = new Set(selected.map((s) => s.exercise_id));
    return library
      .filter((e) => !chosen.has(e.id))
      .filter((e) => (term ? e.name.toLowerCase().includes(term) : true))
      .slice(0, 8);
  }, [library, q, selected]);

  function addExercise(ex: Exercise) {
    setSelected((prev) => [
      ...prev,
      {
        exercise_id: ex.id,
        name: ex.name,
        sets: ex.default_sets != null ? String(ex.default_sets) : "",
        reps: ex.default_reps != null ? String(ex.default_reps) : "",
        duration: ex.default_duration ?? "",
        frequency: ex.default_frequency ?? "",
        instructions: "",
      },
    ]);
    setQ("");
  }

  function updateItem(idx: number, patch: Partial<SelectedItem>) {
    setSelected((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  async function onSave() {
    if (selected.length === 0) {
      toast.error("Add at least one exercise");
      return;
    }
    setSaving(true);
    const res = await createExercisePlan({
      patient_id: patientId,
      title,
      notes: notes || null,
      start_date: startDate || null,
      end_date: endDate || null,
      publish,
      items: selected.map((s) => ({
        exercise_id: s.exercise_id,
        sets: s.sets ? Number(s.sets) : null,
        reps: s.reps ? Number(s.reps) : null,
        duration: s.duration || null,
        frequency: s.frequency || null,
        instructions: s.instructions || null,
      })),
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error ?? "Could not create plan");
      return;
    }
    toast.success(publish ? "Plan published to patient" : "Plan saved as draft");
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> Assign exercises
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Assign exercise plan</DialogTitle>
          <DialogDescription>
            Choose exercises from your library and personalise the dosage for this patient.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="plan-title">Plan title</Label>
              <Input id="plan-title" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="plan-start">Start date</Label>
              <Input id="plan-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="plan-end">End date</Label>
              <Input id="plan-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="plan-notes">Overall instructions</Label>
              <Textarea id="plan-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>

          {/* Exercise picker */}
          <div className="space-y-2">
            <Label>Add exercises</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search your exercise library…"
                className="pl-9"
              />
            </div>
            {q && filtered.length > 0 ? (
              <div className="rounded-lg border bg-card p-1">
                {filtered.map((ex) => (
                  <button
                    key={ex.id}
                    onClick={() => addExercise(ex)}
                    className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-secondary"
                  >
                    <Dumbbell className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">{ex.name}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Selected list */}
          <div className="max-h-72 space-y-3 overflow-y-auto">
            {selected.length === 0 ? (
              <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
                No exercises selected yet.
              </p>
            ) : (
              selected.map((it, idx) => (
                <div key={it.exercise_id} className="rounded-lg border bg-card p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold">{it.name}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setSelected((p) => p.filter((_, i) => i !== idx))}
                      aria-label="Remove"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Input placeholder="Sets" value={it.sets} onChange={(e) => updateItem(idx, { sets: e.target.value })} />
                    <Input placeholder="Reps" value={it.reps} onChange={(e) => updateItem(idx, { reps: e.target.value })} />
                    <Input placeholder="Duration" value={it.duration} onChange={(e) => updateItem(idx, { duration: e.target.value })} />
                    <Input placeholder="Frequency" value={it.frequency} onChange={(e) => updateItem(idx, { frequency: e.target.value })} />
                  </div>
                  <Input
                    className="mt-2"
                    placeholder="Personalised instructions (optional)"
                    value={it.instructions}
                    onChange={(e) => updateItem(idx, { instructions: e.target.value })}
                  />
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between rounded-lg border bg-secondary/40 px-4 py-3">
            <div>
              <p className="text-sm font-medium">Publish to patient portal</p>
              <p className="text-xs text-muted-foreground">
                When on, the patient can see the plan and gets a notification.
              </p>
            </div>
            <Switch checked={publish} onCheckedChange={setPublish} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {publish ? "Publish plan" : "Save draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
