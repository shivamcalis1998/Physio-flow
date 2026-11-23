"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProgressRecord } from "@/lib/supabase/database.types";

const ProgressPanel = dynamic(
  () => import("./progress-panel").then((m) => m.ProgressPanel),
  { ssr: false, loading: () => <Skeleton className="h-80 w-full rounded-xl" /> }
);

export function ProgressPanelLazy(props: { patientId: string; records: ProgressRecord[] }) {
  return <ProgressPanel {...props} />;
}
