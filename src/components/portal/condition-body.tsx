"use client";

import { useState } from "react";
import { BodySilhouette, type BodyMark } from "@/components/anatomy/body-silhouette";
import type { BodyView } from "@/lib/supabase/database.types";

/** Patient-facing read-only body chart with a front/back toggle. */
export function ConditionBody({ marks }: { marks: BodyMark[] }) {
  const [view, setView] = useState<BodyView>("front");
  return (
    <div>
      <div className="mb-3 flex justify-center">
        <div className="flex rounded-full border border-border p-0.5">
          {(["front", "back"] as BodyView[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-full px-4 py-1 text-xs capitalize transition-colors ${
                view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="mx-auto max-h-[52vh] w-full max-w-[14rem]">
        <BodySilhouette view={view} marks={marks} />
      </div>
    </div>
  );
}
