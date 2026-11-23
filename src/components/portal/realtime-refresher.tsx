"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Invisible helper: subscribes to the patient's program/notification changes
 * and refreshes the current page live (no manual reload) when the clinic marks
 * a day, edits the routine, completes the program, or sends a notification.
 */
export function RealtimeRefresher({
  patientId,
  userId,
}: {
  patientId: string;
  userId: string;
}) {
  const router = useRouter();

  React.useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 250);
    };

    const channel = supabase
      .channel("portal-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "treatment_programs", filter: `patient_id=eq.${patientId}` },
        refresh
      )
      // program_days has no patient_id column — RLS limits delivery to this patient's rows.
      .on("postgres_changes", { event: "*", schema: "public", table: "program_days" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "program_exercises" }, refresh)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` },
        refresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointments", filter: `patient_id=eq.${patientId}` },
        refresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "treatment_sessions", filter: `patient_id=eq.${patientId}` },
        refresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "progress_records", filter: `patient_id=eq.${patientId}` },
        refresh
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [patientId, userId, router]);

  return null;
}
