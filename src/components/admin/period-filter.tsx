"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";

/** URL-driven period selector (week / month / all) for server-rendered tables. */
export function PeriodFilter({ paramKey = "period" }: { paramKey?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get(paramKey) ?? "month";

  const options: { key: string; label: string }[] = [
    { key: "week", label: "This week" },
    { key: "month", label: "This month" },
    { key: "all", label: "All time" },
  ];

  function set(value: string) {
    const next = new URLSearchParams(params.toString());
    next.set(paramKey, value);
    router.replace(`${pathname}?${next.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => (
        <Button
          key={o.key}
          size="sm"
          variant={current === o.key ? "default" : "outline"}
          onClick={() => set(o.key)}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}
