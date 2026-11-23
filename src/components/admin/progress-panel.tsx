"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Loader2, Plus, LineChart as LineChartIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { toast } from "@/components/ui/sonner";
import { addProgressRecord } from "@/lib/actions/progress";
import { METRIC_LABEL, formatDate } from "@/lib/utils";
import type { ProgressRecord, ProgressMetric } from "@/lib/supabase/database.types";
import type { ProgressInput } from "@/lib/validation/progress";

const METRICS = Object.keys(METRIC_LABEL) as ProgressMetric[];

export function ProgressPanel({
  patientId,
  records,
}: {
  patientId: string;
  records: ProgressRecord[];
}) {
  const router = useRouter();
  const [metric, setMetric] = React.useState<ProgressMetric>("pain");
  const [open, setOpen] = React.useState(false);

  const series = React.useMemo(() => {
    return records
      .filter((r) => r.metric === metric)
      .sort((a, b) => a.recorded_on.localeCompare(b.recorded_on))
      .map((r) => ({
        date: formatDate(r.recorded_on, { day: "numeric", month: "short" }),
        value: Number(r.value),
      }));
  }, [records, metric]);

  const { register, handleSubmit, reset, setValue, watch, formState: { isSubmitting } } =
    useForm<ProgressInput>({
      defaultValues: {
        patient_id: patientId,
        recorded_on: new Date().toISOString().slice(0, 10),
        metric: "pain",
      },
    });

  async function onSubmit(values: ProgressInput) {
    const res = await addProgressRecord(values);
    if (!res.ok) {
      toast.error(res.error ?? "Could not save");
      return;
    }
    toast.success("Measurement added");
    setOpen(false);
    reset({
      patient_id: patientId,
      recorded_on: new Date().toISOString().slice(0, 10),
      metric: values.metric,
    });
    setMetric(values.metric as ProgressMetric);
    router.refresh();
  }

  const first = series[0]?.value;
  const last = series[series.length - 1]?.value;
  const delta = first != null && last != null ? last - first : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-56">
          <Select value={metric} onValueChange={(v) => setMetric(v as ProgressMetric)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METRICS.map((m) => (
                <SelectItem key={m} value={m}>
                  {METRIC_LABEL[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <Plus className="h-4 w-4" /> Add measurement
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add measurement</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <input type="hidden" {...register("patient_id")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Metric</Label>
                  <Select
                    value={watch("metric")}
                    onValueChange={(v) => setValue("metric", v as ProgressMetric)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {METRICS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {METRIC_LABEL[m]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="recorded_on">Date</Label>
                  <input type="hidden" {...register("recorded_on", { required: true })} />
                  <DatePicker
                    value={watch("recorded_on")}
                    onChange={(v) => setValue("recorded_on", v, { shouldDirty: true })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="value">Value</Label>
                  <Input id="value" type="number" step="0.1" {...register("value", { required: true })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="unit">Unit</Label>
                  <Input id="unit" placeholder="e.g. degrees, 0–10" {...register("unit")} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="notes">Notes</Label>
                  <Textarea id="notes" rows={2} {...register("notes")} />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Save
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {series.length === 0 ? (
        <EmptyState
          icon={LineChartIcon}
          title={`No ${METRIC_LABEL[metric].toLowerCase()} recorded`}
          description="Add measurements to visualise this patient's recovery over time."
        />
      ) : (
        <div className="rounded-xl border bg-card p-4">
          <div className="mb-4 flex items-baseline gap-3">
            <span className="text-3xl font-semibold tabular-nums">{last}</span>
            {delta != null && delta !== 0 ? (
              <span
                className={
                  // For pain, lower is better; for others higher is better.
                  (metric === "pain" ? delta < 0 : delta > 0)
                    ? "text-sm font-medium text-success"
                    : "text-sm font-medium text-destructive"
                }
              >
                {delta > 0 ? "+" : ""}
                {delta.toFixed(1)} since first
              </span>
            ) : null}
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="date"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  width={36}
                />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "0.6rem",
                    fontSize: "0.8rem",
                    color: "hsl(var(--popover-foreground))",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  name={METRIC_LABEL[metric]}
                  stroke="hsl(var(--chart-1))"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "hsl(var(--chart-1))" }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
