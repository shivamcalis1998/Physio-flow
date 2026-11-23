"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { createExercise, updateExercise } from "@/lib/actions/exercises";
import type { Exercise, ExerciseCategory } from "@/lib/supabase/database.types";

type FormValues = {
  name: string;
  category: string;
  description: string;
  instructions: string;
  target_muscles: string;
  starting_position: string;
  default_sets: string;
  default_reps: string;
  default_duration: string;
  default_frequency: string;
  precautions: string;
  media_url: string;
  media_type: "none" | "image" | "video";
  difficulty: "beginner" | "intermediate" | "advanced";
};

function toDefaults(e?: Exercise | null): FormValues {
  return {
    name: e?.name ?? "",
    category: e?.category ?? "",
    description: e?.description ?? "",
    instructions: e?.instructions ?? "",
    target_muscles: e?.target_muscles ?? "",
    starting_position: e?.starting_position ?? "",
    default_sets: e?.default_sets != null ? String(e.default_sets) : "",
    default_reps: e?.default_reps != null ? String(e.default_reps) : "",
    default_duration: e?.default_duration ?? "",
    default_frequency: e?.default_frequency ?? "",
    precautions: e?.precautions ?? "",
    media_url: e?.media_url ?? "",
    media_type: e?.media_type ?? "none",
    difficulty: e?.difficulty ?? "beginner",
  };
}

export function ExerciseFormDialog({
  exercise,
  categories,
  open,
  onOpenChange,
}: {
  exercise?: Exercise | null;
  categories: ExerciseCategory[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const isEdit = Boolean(exercise);
  const { register, handleSubmit, reset, setValue, watch, formState: { isSubmitting } } =
    useForm<FormValues>({ defaultValues: toDefaults(exercise) });

  React.useEffect(() => {
    if (open) reset(toDefaults(exercise));
  }, [open, exercise, reset]);

  async function onSubmit(values: FormValues) {
    const res = isEdit
      ? await updateExercise(exercise!.id, values)
      : await createExercise(values);
    if (!res.ok) {
      toast.error(res.error ?? "Could not save");
      return;
    }
    toast.success(isEdit ? "Exercise updated" : "Exercise added");
    onOpenChange(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit exercise" : "Add exercise"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="name">Name *</Label>
              <Input id="name" {...register("name", { required: true })} />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={watch("category")} onValueChange={(v) => setValue("category", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Difficulty</Label>
              <Select
                value={watch("difficulty")}
                onValueChange={(v) => setValue("difficulty", v as FormValues["difficulty"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="beginner">Beginner</SelectItem>
                  <SelectItem value="intermediate">Intermediate</SelectItem>
                  <SelectItem value="advanced">Advanced</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" rows={2} {...register("description")} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="instructions">Step-by-step instructions</Label>
              <Textarea id="instructions" rows={4} {...register("instructions")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="target_muscles">Target muscles</Label>
              <Input id="target_muscles" {...register("target_muscles")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="starting_position">Starting position</Label>
              <Input id="starting_position" {...register("starting_position")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="default_sets">Default sets</Label>
              <Input id="default_sets" type="number" min={0} {...register("default_sets")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="default_reps">Default reps</Label>
              <Input id="default_reps" type="number" min={0} {...register("default_reps")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="default_duration">Duration</Label>
              <Input id="default_duration" placeholder="e.g. 30 sec hold" {...register("default_duration")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="default_frequency">Frequency</Label>
              <Input id="default_frequency" placeholder="e.g. 2x daily" {...register("default_frequency")} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="precautions">Precautions</Label>
              <Textarea id="precautions" rows={2} {...register("precautions")} />
            </div>
            <div className="space-y-1.5">
              <Label>Media type</Label>
              <Select
                value={watch("media_type")}
                onValueChange={(v) => setValue("media_type", v as FormValues["media_type"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="image">Image</SelectItem>
                  <SelectItem value="video">Video</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="media_url">Media URL</Label>
              <Input id="media_url" placeholder="https://…" {...register("media_url")} />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isEdit ? "Save" : "Add exercise"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
