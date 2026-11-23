"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Circle,
  Dumbbell,
  Video,
  Loader2,
  MessageSquarePlus,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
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
import { toast } from "@/components/ui/sonner";
import {
  logExerciseCompletion,
  removeExerciseCompletion,
} from "@/lib/actions/patient-portal";
import { formatDate, cn } from "@/lib/utils";
import type { PortalPlan, PortalPlanItem } from "@/lib/queries/portal";

function FeedbackDialog({ item }: { item: PortalPlanItem }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [difficulty, setDifficulty] = React.useState("");
  const [discomfort, setDiscomfort] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    setBusy(true);
    const res = await logExerciseCompletion({
      plan_item_id: item.id,
      status: "done",
      difficulty_feedback: difficulty ? Number(difficulty) : null,
      discomfort: discomfort ? Number(discomfort) : null,
      notes: notes || null,
    });
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Could not send");
    toast.success("Thanks — your feedback was shared with Khushboo");
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <MessageSquarePlus className="h-4 w-4" /> Feedback
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>How did it feel?</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="diff">Difficulty (1–5)</Label>
              <Input
                id="diff"
                type="number"
                min={1}
                max={5}
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="disc">Discomfort (0–10)</Label>
              <Input
                id="disc"
                type="number"
                min={0}
                max={10}
                value={discomfort}
                onChange={(e) => setDiscomfort(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fnotes">Notes (optional)</Label>
            <Textarea
              id="fnotes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anything you'd like Khushboo to know…"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Mark done &amp; send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExerciseItem({ item, done }: { item: PortalPlanItem; done: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const ex = item.exercise;

  async function toggle() {
    setBusy(true);
    const res = done
      ? await removeExerciseCompletion(item.id, today)
      : await logExerciseCompletion({ plan_item_id: item.id, status: "done" });
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Failed");
    toast.success(done ? "Marked not done" : "Nice work — marked done!");
    router.refresh();
  }

  const dose = [
    item.sets ? `${item.sets} sets` : null,
    item.reps ? `${item.reps} reps` : null,
    item.duration,
    item.frequency,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={cn("rounded-lg border p-4", done && "bg-success/5 border-success/30")}>
      <div className="flex items-start gap-3">
        <button
          onClick={toggle}
          disabled={busy}
          className="mt-0.5 shrink-0"
          aria-label={done ? "Mark not done" : "Mark done"}
        >
          {busy ? (
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          ) : done ? (
            <CheckCircle2 className="h-6 w-6 text-success" />
          ) : (
            <Circle className="h-6 w-6 text-muted-foreground" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-medium">{ex?.name ?? "Exercise"}</h4>
            {dose ? <span className="text-xs text-primary">{dose}</span> : null}
          </div>
          {ex?.instructions ? (
            <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
              {ex.instructions}
            </p>
          ) : ex?.description ? (
            <p className="mt-1 text-sm text-muted-foreground">{ex.description}</p>
          ) : null}
          {item.instructions ? (
            <p className="mt-2 rounded-md bg-secondary/60 p-2 text-sm">
              <span className="font-medium">Note from Khushboo: </span>
              {item.instructions}
            </p>
          ) : null}
          {ex?.precautions ? (
            <p className="mt-2 text-xs text-warning">⚠ {ex.precautions}</p>
          ) : null}
          <div className="mt-2 flex items-center gap-2">
            {ex?.media_url ? (
              <Button asChild variant="ghost" size="sm">
                <a href={ex.media_url} target="_blank" rel="noreferrer">
                  <Video className="h-4 w-4" /> Watch demo
                </a>
              </Button>
            ) : null}
            {!done ? <FeedbackDialog item={item} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PortalExercises({
  plans,
  doneToday,
}: {
  plans: PortalPlan[];
  doneToday: string[];
}) {
  const doneSet = new Set(doneToday);

  if (plans.length === 0) {
    return (
      <EmptyState
        icon={Dumbbell}
        title="No exercises assigned yet"
        description="When Khushboo prescribes exercises, they'll appear here with full instructions."
      />
    );
  }

  return (
    <div className="space-y-6">
      {plans.map((plan) => {
        const total = plan.items.length;
        const completed = plan.items.filter((i) => doneSet.has(i.id)).length;
        return (
          <Card key={plan.id}>
            <CardHeader className="flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle>{plan.title}</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {plan.start_date ? `From ${formatDate(plan.start_date)}` : ""}
                  {plan.end_date ? ` to ${formatDate(plan.end_date)}` : ""}
                </p>
              </div>
              <Badge variant={completed === total ? "success" : "muted"}>
                {completed}/{total} done today
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {plan.notes ? (
                <p className="rounded-lg bg-secondary/50 p-3 text-sm">{plan.notes}</p>
              ) : null}
              {plan.items.map((item) => (
                <ExerciseItem key={item.id} item={item} done={doneSet.has(item.id)} />
              ))}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
