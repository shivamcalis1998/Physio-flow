"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Play,
  CheckCircle2,
  SkipForward,
  Undo2,
  Flag,
  Dumbbell,
  Plus,
  Search,
  X,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import {
  startProgramForPatient,
  setProgramExercises,
  markProgramDay,
  undoLastDay,
  completeProgram,
  dismissSkipRequest,
  acceptSkipRequest,
} from "@/lib/actions/programs";
import { offerWhatsApp } from "@/lib/whatsapp-toast";
import { formatDate, formatClockRange, cn } from "@/lib/utils";
import type {
  TreatmentProgram,
  ProgramDay,
  Exercise,
} from "@/lib/supabase/database.types";

export interface ProgramExerciseView {
  id: string;
  sets: number | null;
  reps: number | null;
  duration: string | null;
  frequency: string | null;
  instructions: string | null;
  exercise: { id: string; name: string } | null;
}

interface SelItem {
  exercise_id: string;
  name: string;
  sets: string;
  reps: string;
  duration: string;
  frequency: string;
}

function ExercisesDialog({
  programId,
  patientId,
  current,
  library,
}: {
  programId: string;
  patientId: string;
  current: ProgramExerciseView[];
  library: Exercise[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [sel, setSel] = React.useState<SelItem[]>([]);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setSel(
        current.map((it) => ({
          exercise_id: it.exercise?.id ?? "",
          name: it.exercise?.name ?? "Exercise",
          sets: it.sets != null ? String(it.sets) : "",
          reps: it.reps != null ? String(it.reps) : "",
          duration: it.duration ?? "",
          frequency: it.frequency ?? "",
        }))
      );
      setQ("");
    }
  }, [open, current]);

  const filtered = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    const chosen = new Set(sel.map((s) => s.exercise_id));
    return library
      .filter((e) => !chosen.has(e.id))
      .filter((e) => (term ? e.name.toLowerCase().includes(term) : true))
      .slice(0, 8);
  }, [library, q, sel]);

  function add(ex: Exercise) {
    setSel((p) => [
      ...p,
      {
        exercise_id: ex.id,
        name: ex.name,
        sets: ex.default_sets != null ? String(ex.default_sets) : "",
        reps: ex.default_reps != null ? String(ex.default_reps) : "",
        duration: ex.default_duration ?? "",
        frequency: ex.default_frequency ?? "",
      },
    ]);
    setQ("");
  }

  async function save() {
    setSaving(true);
    const res = await setProgramExercises(
      programId,
      patientId,
      sel.map((s) => ({
        exercise_id: s.exercise_id,
        sets: s.sets ? Number(s.sets) : null,
        reps: s.reps ? Number(s.reps) : null,
        duration: s.duration || null,
        frequency: s.frequency || null,
      }))
    );
    setSaving(false);
    if (!res.ok) return toast.error(res.error ?? "Failed");
    toast.success("Daily routine saved");
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Dumbbell className="h-4 w-4" /> Edit routine
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Daily exercise routine</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search exercises to add…"
              className="pl-9"
            />
          </div>
          {q && filtered.length > 0 ? (
            <div className="rounded-lg border p-1">
              {filtered.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => add(ex)}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-secondary"
                >
                  <Plus className="h-4 w-4 text-primary" /> {ex.name}
                </button>
              ))}
            </div>
          ) : null}
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {sel.length === 0 ? (
              <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
                No exercises yet — search above to add.
              </p>
            ) : (
              sel.map((it, idx) => (
                <div key={it.exercise_id} className="rounded-lg border p-2">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-sm font-medium">{it.name}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setSel((p) => p.filter((_, i) => i !== idx))}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <Input placeholder="Sets" value={it.sets} onChange={(e) => setSel((p) => p.map((x, i) => (i === idx ? { ...x, sets: e.target.value } : x)))} />
                    <Input placeholder="Reps" value={it.reps} onChange={(e) => setSel((p) => p.map((x, i) => (i === idx ? { ...x, reps: e.target.value } : x)))} />
                    <Input placeholder="Duration" value={it.duration} onChange={(e) => setSel((p) => p.map((x, i) => (i === idx ? { ...x, duration: e.target.value } : x)))} />
                    <Input placeholder="Freq" value={it.frequency} onChange={(e) => setSel((p) => p.map((x, i) => (i === idx ? { ...x, frequency: e.target.value } : x)))} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save routine
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProgramManager({
  patientId,
  program,
  exercises,
  days,
  library,
}: {
  patientId: string;
  program: TreatmentProgram | null;
  exercises: ProgramExerciseView[];
  days: ProgramDay[];
  library: Exercise[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [startTime, setStartTime] = React.useState("");
  const [endTime, setEndTime] = React.useState("");
  const [completeOpen, setCompleteOpen] = React.useState(false);

  async function run(
    fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>,
    msg: string
  ) {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (res.ok) {
      const data = res.data as
        | { whatsappPhone?: string | null; whatsappMessage?: string }
        | undefined;
      if (data?.whatsappPhone && data.whatsappMessage) {
        offerWhatsApp(data.whatsappPhone, data.whatsappMessage, msg);
      } else {
        toast.success(msg);
      }
      setNote("");
      setStartTime("");
      setEndTime("");
      router.refresh();
    } else toast.error(res.error ?? "Failed");
  }

  if (!program) {
    return (
      <EmptyState
        icon={Play}
        title="No active program"
        description="Start a treatment program to begin Day 1 for this patient."
        action={
          <Button
            disabled={busy}
            onClick={() => run(() => startProgramForPatient(patientId), "Program started")}
          >
            <Play className="h-4 w-4" /> Start program
          </Button>
        }
      />
    );
  }

  const isActive = program.status === "active";

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              {program.title}
              <Badge variant={isActive ? "success" : program.status === "completed" ? "info" : "muted"}>
                {program.status}
              </Badge>
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Started {formatDate(program.started_on)}
              {program.completed_on ? ` · Completed ${formatDate(program.completed_on)}` : ""}
            </p>
          </div>
          <ExercisesDialog
            programId={program.id}
            patientId={patientId}
            current={exercises}
            library={library}
          />
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Daily routine */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Daily routine
            </p>
            {exercises.length === 0 ? (
              <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                No exercises assigned yet — use &quot;Edit routine&quot;.
              </p>
            ) : (
              <div className="space-y-1.5">
                {exercises.map((it) => (
                  <div key={it.id} className="flex items-center gap-3 rounded-lg border p-2.5 text-sm">
                    <Dumbbell className="h-4 w-4 text-primary" />
                    <span className="flex-1 font-medium">{it.exercise?.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {[it.sets && `${it.sets}×`, it.reps && `${it.reps}`, it.duration, it.frequency]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Patient skip request (for a future date) */}
          {isActive && program.skip_requested_date ? (
            <div className="rounded-xl border border-warning/40 bg-warning/10 p-4">
              <p className="text-sm font-medium text-warning">
                Patient requested to skip {formatDate(program.skip_requested_date)}
                {program.skip_requested_to && program.skip_requested_to !== program.skip_requested_date
                  ? ` – ${formatDate(program.skip_requested_to)}`
                  : ""}
              </p>
              {program.skip_request_note ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  &ldquo;{program.skip_request_note}&rdquo;
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    run(() => acceptSkipRequest(program.id, patientId), "Skip accepted")
                  }
                >
                  <SkipForward className="h-4 w-4" /> Accept skip
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => run(() => dismissSkipRequest(program.id, patientId), "Skip denied")}
                >
                  Deny
                </Button>
              </div>
            </div>
          ) : null}

          {/* Day controls */}
          {isActive ? (
            <div className="rounded-xl border bg-secondary/40 p-4">
              <p className="text-sm font-medium">
                Day <span className="text-lg font-bold text-primary">{program.current_day}</span> is current
              </p>
              <Textarea
                className="mt-2"
                rows={2}
                placeholder="Optional note for this day…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label htmlFor="visit-start" className="text-xs text-muted-foreground">
                    Visit start
                  </Label>
                  <Input
                    id="visit-start"
                    type="time"
                    className="w-[8.5rem]"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="visit-end" className="text-xs text-muted-foreground">
                    Visit end
                  </Label>
                  <Input
                    id="visit-end"
                    type="time"
                    className="w-[8.5rem]"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
                <p className="pb-2 text-xs text-muted-foreground">
                  Optional — recorded on the completed day, shown to the patient and on the bill.
                </p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  disabled={busy}
                  onClick={() =>
                    run(
                      () =>
                        markProgramDay(program.id, patientId, "completed", note, {
                          startedAt: startTime,
                          endedAt: endTime,
                        }),
                      `Day ${program.current_day} completed`
                    )
                  }
                >
                  <CheckCircle2 className="h-4 w-4" /> Mark Day {program.current_day} completed
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => run(() => markProgramDay(program.id, patientId, "skipped", note), `Day ${program.current_day} skipped`)}
                >
                  <SkipForward className="h-4 w-4" /> Skip day
                </Button>
                {days.length > 0 ? (
                  <Button variant="ghost" disabled={busy} onClick={() => run(() => undoLastDay(program.id, patientId), "Last day undone")}>
                    <Undo2 className="h-4 w-4" /> Undo last
                  </Button>
                ) : null}
                <Button variant="ghost" className="text-destructive ml-auto" disabled={busy} onClick={() => setCompleteOpen(true)}>
                  <Flag className="h-4 w-4" /> Complete program
                </Button>
              </div>
            </div>
          ) : null}

          {/* Day history */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Day history
            </p>
            {days.length === 0 ? (
              <p className="text-sm text-muted-foreground">No days logged yet.</p>
            ) : (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {days
                  .slice()
                  .sort((a, b) => a.day_number - b.day_number)
                  .map((d) => (
                    <div
                      key={d.id}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border p-2 text-sm",
                        d.status === "completed" ? "border-success/30 bg-success/5" : "border-muted bg-muted/40"
                      )}
                    >
                      {d.status === "completed" ? (
                        <CheckCircle2 className="h-4 w-4 text-success" />
                      ) : (
                        <SkipForward className="h-4 w-4 text-muted-foreground" />
                      )}
                      <span className="font-medium">Day {d.day_number}</span>
                      <span className="text-muted-foreground">· {d.status}</span>
                      {formatClockRange(d.started_at, d.ended_at) ? (
                        <span className="text-xs text-muted-foreground">
                          · {formatClockRange(d.started_at, d.ended_at)}
                        </span>
                      ) : null}
                      <span className="ml-auto text-xs text-muted-foreground">{formatDate(d.performed_on)}</span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={completeOpen}
        onOpenChange={setCompleteOpen}
        title="Complete this program?"
        description="This marks the program finished. The patient can request a new program afterwards."
        confirmLabel="Complete program"
        loading={busy}
        onConfirm={() => {
          setCompleteOpen(false);
          run(() => completeProgram(program.id, patientId), "Program completed");
        }}
      />
    </div>
  );
}
