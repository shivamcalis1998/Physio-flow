"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { Analytics } from "@/lib/queries/analytics";

function ChartsSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-72 rounded-xl" />
      ))}
    </div>
  );
}

// Defer the Recharts bundle so the dashboard renders instantly.
const AnalyticsCharts = dynamic(
  () => import("./analytics-charts").then((m) => m.AnalyticsCharts),
  { ssr: false, loading: () => <ChartsSkeleton /> }
);

export function AnalyticsSection({ data }: { data: Analytics }) {
  return <AnalyticsCharts data={data} />;
}
