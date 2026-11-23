"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Dumbbell,
  Pencil,
  Trash2,
  Video,
  ImageIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExerciseFormDialog } from "./exercise-form";
import { toast } from "@/components/ui/sonner";
import { deleteExercise } from "@/lib/actions/exercises";
import { cn } from "@/lib/utils";
import type { Exercise, ExerciseCategory } from "@/lib/supabase/database.types";

const diffVariant: Record<string, React.ComponentProps<typeof Badge>["variant"]> = {
  beginner: "success",
  intermediate: "warning",
  advanced: "destructive",
};

export function ExerciseLibrary({
  exercises,
  categories,
}: {
  exercises: Exercise[];
  categories: ExerciseCategory[];
}) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState("all");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Exercise | null>(null);
  const [deleting, setDeleting] = React.useState<Exercise | null>(null);
  const [busy, setBusy] = React.useState(false);

  const catName = React.useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const filtered = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    return exercises.filter((e) => {
      if (cat !== "all" && e.category !== cat) return false;
      if (term && !e.name.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [exercises, q, cat]);

  async function onDelete() {
    if (!deleting) return;
    setBusy(true);
    const res = await deleteExercise(deleting.id);
    setBusy(false);
    setDeleting(null);
    if (res.ok) {
      toast.success("Exercise deleted");
      router.refresh();
    } else toast.error(res.error ?? "Failed");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search exercises…"
            className="pl-9"
          />
        </div>
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger className="sm:w-60">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" /> Add exercise
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="No exercises found"
          description="Adjust your search or add a new exercise to your library."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ex) => (
            <Card key={ex.id} className="flex flex-col p-5">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Dumbbell className="h-5 w-5" />
                </div>
                <div className="flex items-center gap-1">
                  {ex.media_type === "video" ? (
                    <Video className="h-4 w-4 text-muted-foreground" />
                  ) : ex.media_type === "image" ? (
                    <ImageIcon className="h-4 w-4 text-muted-foreground" />
                  ) : null}
                  <Badge variant={diffVariant[ex.difficulty]}>{ex.difficulty}</Badge>
                </div>
              </div>
              <h3 className="font-semibold">{ex.name}</h3>
              {ex.category ? (
                <p className="text-xs text-muted-foreground">{catName[ex.category] ?? ex.category}</p>
              ) : null}
              {ex.description ? (
                <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{ex.description}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                {ex.default_sets ? <Badge variant="muted">{ex.default_sets} sets</Badge> : null}
                {ex.default_reps ? <Badge variant="muted">{ex.default_reps} reps</Badge> : null}
                {ex.default_frequency ? <Badge variant="muted">{ex.default_frequency}</Badge> : null}
              </div>
              <div className="mt-4 flex items-center gap-1 border-t pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setEditing(ex);
                    setFormOpen(true);
                  }}
                >
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn("text-destructive hover:text-destructive")}
                  onClick={() => setDeleting(ex)}
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ExerciseFormDialog
        exercise={editing}
        categories={categories}
        open={formOpen}
        onOpenChange={setFormOpen}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Delete this exercise?"
        description={`"${deleting?.name}" will be removed from your library. Existing patient plans keep their copy.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={onDelete}
      />
    </div>
  );
}
