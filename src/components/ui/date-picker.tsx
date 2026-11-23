"use client";

import * as React from "react";
import { format } from "date-fns";
import type { DateRange, Matcher } from "react-day-picker";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function toDate(s?: string | null): Date | undefined {
  if (!s) return undefined;
  const d = new Date(`${s}T00:00:00`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}
function toIso(d?: Date): string {
  return d ? format(d, "yyyy-MM-dd") : "";
}

/** Single-date picker with an Airbnb-style calendar. Value is "YYYY-MM-DD". */
export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  min,
  max,
  disabled,
  id,
  className,
}: {
  value?: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const selected = toDate(value);
  const disabledMatcher: Matcher[] = [];
  const minD = toDate(min);
  const maxD = toDate(max);
  if (minD) disabledMatcher.push({ before: minD });
  if (maxD) disabledMatcher.push({ after: maxD });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            "w-full justify-start gap-2 font-normal",
            !selected && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="h-4 w-4" />
          {selected ? format(selected, "d MMM yyyy") : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          disabled={disabledMatcher.length ? disabledMatcher : undefined}
          onSelect={(d) => {
            onChange(toIso(d));
            setOpen(false);
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}

/** Date-range picker with an Airbnb-style calendar. Values are "YYYY-MM-DD". */
export function DateRangePicker({
  from,
  to,
  onChange,
  min,
  placeholder = "Pick dates",
  id,
  className,
}: {
  from?: string | null;
  to?: string | null;
  onChange: (range: { from: string; to: string }) => void;
  min?: string;
  placeholder?: string;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const fromD = toDate(from);
  const range: DateRange | undefined = fromD ? { from: fromD, to: toDate(to) } : undefined;
  const minD = toDate(min);
  const disabledMatcher: Matcher[] | undefined = minD ? [{ before: minD }] : undefined;

  const label = range?.from
    ? range.to
      ? `${format(range.from, "d MMM")} – ${format(range.to, "d MMM yyyy")}`
      : format(range.from, "d MMM yyyy")
    : placeholder;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className={cn(
            "w-full justify-start gap-2 font-normal",
            !range?.from && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="h-4 w-4" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="range"
          selected={range}
          defaultMonth={range?.from}
          disabled={disabledMatcher}
          numberOfMonths={1}
          onSelect={(r) => {
            onChange({ from: toIso(r?.from), to: toIso(r?.to ?? r?.from) });
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
