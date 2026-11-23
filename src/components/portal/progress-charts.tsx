"use client";

import * as React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Activity } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { METRIC_LABEL, formatDate } from "@/lib/utils";
import type { ProgressRecord, ProgressMetric } from "@/lib/supabase/database.types";

export function ProgressCharts({ records }: { records: ProgressRecord[] }) {
  const available = React.useMemo(() => {
    const set = new Set(records.map((r) => r.metric));
    return (Object.keys(METRIC_LABEL) as ProgressMetric[]).filter((m) => set.has(m));
  }, [records]);

  const [metric, setMetric] = React.useState<ProgressMetric>(available[0] ?? "pain");

  React.useEffect(() => {
    if (available.length && !available.includes(metric)) setMetric(available[0]);
  }, [available, metric]);

  const series = React.useMemo(
    () =>
      records
        .filter((r) => r.metric === metric)
        .sort((a, b) => a.recorded_on.localeCompare(b.recorded_on))
        .map((r) => ({
          date: formatDate(r.recorded_on, { day: "numeric", month: "short" }),
          value: Number(r.value),
        })),
    [records, metric]
  );

  if (available.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No measurements yet"
        description="Your recovery measurements will appear here as Khushboo records them."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="w-full sm:w-60">
        <Select value={metric} onValueChange={(v) => setMetric(v as ProgressMetric)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {available.map((m) => (
              <SelectItem key={m} value={m}>
                {METRIC_LABEL[m]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} width={36} />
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
  );
}
