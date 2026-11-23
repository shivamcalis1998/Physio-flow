import * as React from "react";
import { cn } from "@/lib/utils";

/** PhysioFlow mark: a leaf/pulse motif in sage green. */
export function Logo({
  className,
  withWordmark = true,
  size = 32,
}: {
  className?: string;
  withWordmark?: boolean;
  size?: number;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="40" height="40" rx="11" fill="hsl(var(--primary))" />
        <path
          d="M9 22.5c3.2 0 3.2-7 6.4-7 3.2 0 3.2 11 6.4 11 3.2 0 3.2-9 6.4-9 1.6 0 2.4 2 3.8 2"
          stroke="hsl(var(--primary-foreground))"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="12" r="2.2" fill="hsl(var(--primary-foreground))" opacity="0.9" />
      </svg>
      {withWordmark ? (
        <span className="font-display text-lg font-semibold tracking-tight text-foreground">
          Physio<span className="text-primary">Flow</span>
        </span>
      ) : null}
    </span>
  );
}
