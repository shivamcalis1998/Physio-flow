"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProgressRecord } from "@/lib/supabase/database.types";

const ProgressCharts = dynamic(
  () => import("./progress-charts").then((m) => m.ProgressCharts),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-xl" /> }
);

export function ProgressChartsLazy({ records }: { records: ProgressRecord[] }) {
  return <ProgressCharts records={records} />;
}
