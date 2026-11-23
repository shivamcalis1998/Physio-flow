"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Search, X, Loader2, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { scheduleDay } from "@/lib/actions/appointments";
import { APPOINTMENT_TYPE_LABEL } from "@/lib/utils";
import type { AppointmentType } from "@/lib/supabase/database.types";

interface PatientOption {
  id: string;
  full_name: string;
}
interface Selected {
  id: string;
  name: string;
  time: string;
  duration: number;
}

function addMinutes(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = h * 60 + m + mins;
  const nh = Math.floor((total % (24 * 60)) / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}

/** Re-stack every row's start from `startFrom` using each row's own duration,
 *  so back-to-back sessions never overlap regardless of their lengths. */
function restack(list: Selected[], startFrom: string): Selected[] {
  const out: Selected[] = [];
  let cursor = startFrom;
  for (const row of list) {
    out.push({ ...row, time: cursor });
    cursor = addMinutes(cursor, row.duration || 0);
  }
  return out;
}

export function ScheduleDayDialog({
  patients,
  defaultDate,
  skips = [],
}: {
  patients: PatientOption[];
  defaultDate: string;
  /** Accepted skips: these patients can't be scheduled on their skip date. */
  skips?: { patientId: string; date: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState(defaultDate);
  const [startFrom, setStartFrom] = React.useState("09:00");
  const [defaultDur, setDefaultDur] = React.useState(45);
  const [type, setType] = React.useState<AppointmentType>("treatment");
  const [q, setQ] = React.useState("");
  const [sel, setSel] = React.useState<Selected[]>([]);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setDate(defaultDate);
      setSel([]);
      setQ("");
      setStartFrom("09:00");
    }
  }, [open, defaultDate]);

  // Patients with an accepted skip on the currently selected date.
  const skippedForDate = React.useMemo(
    () => new Set(skips.filter((s) => s.date === date).map((s) => s.patientId)),
    [skips, date]
  );

  const chosen = new Set(sel.map((s) => s.id));
  const filtered = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    return patients
      .filter((p) => !chosen.has(p.id))
      .filter((p) => (term ? p.full_name.toLowerCase().includes(term) : true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patients, q, sel]);

  function onDateChange(value: string) {
    setDate(value);
    // Drop any already-selected patient who is skipped on the new date.
    const skippedNow = new Set(skips.filter((s) => s.date === value).map((s) => s.patientId));
    setSel((prev) => restack(prev.filter((s) => !skippedNow.has(s.id)), startFrom));
  }

  function add(p: PatientOption) {
    if (skippedForDate.has(p.id)) return;
    setSel((prev) =>
      restack([...prev, { id: p.id, name: p.full_name, time: startFrom, duration: defaultDur }], startFrom)
    );
    setQ("");
  }

  function addAll() {
    setSel((prev) => {
      const next = [...prev];
      for (const p of filtered) {
        if (skippedForDate.has(p.id)) continue;
        next.push({ id: p.id, name: p.full_name, time: startFrom, duration: defaultDur });
      }
      return restack(next, startFrom);
    });
    setQ("");
  }

  function setRowDuration(idx: number, duration: number) {
    setSel((prev) => {
      const next = prev.map((x, i) => (i === idx ? { ...x, duration } : x));
      return restack(next, startFrom); // shift everyone after to avoid clashes
    });
  }

  function setRowTime(idx: number, time: string) {
    // Manual time edit becomes the anchor; everything after re-stacks from it.
    setSel((prev) => {
      const next = prev.map((x, i) => (i === idx ? { ...x, time } : x));
      const head = next.slice(0, idx);
      const tail = restack(next.slice(idx), time);
      return [...head, ...tail];
    });
  }

  function onStartFromChange(value: string) {
    setStartFrom(value);
    setSel((prev) => restack(prev, value));
  }

  async function save() {
    if (sel.length === 0) return toast.error("Add at least one patient");
    setBusy(true);
    const res = await scheduleDay(
      date,
      sel.map((s) => ({ patient_id: s.id, start_time: s.time, duration: s.duration, type }))
    );
    setBusy(false);
    if (!res.ok) return toast.error(res.error ?? "Could not schedule");

    const { created, failed } = res.data!;
    if (created > 0) toast.success(`Scheduled ${created} appointment${created > 1 ? "s" : ""}`);
    if (failed.length) {
      const names = failed
        .map((f) => sel.find((s) => s.id === f.patient_id)?.name ?? "patient")
        .join(", ");
      toast.error(`Couldn't schedule ${failed.length}: ${names} (time clash with an existing one)`);
    }
    if (failed.length === 0) setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <CalendarPlus className="h-4 w-4" /> Schedule day
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Schedule the day</DialogTitle>
          <DialogDescription>
            Add patients, then set each one&apos;s own length. Times stack automatically so they
            never overlap — edit any time or duration and the rest shift.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Date</Label>
              <DatePicker value={date} onChange={onDateChange} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sd-start">Start from</Label>
              <Input
                id="sd-start"
                type="time"
                value={startFrom}
                onChange={(e) => onStartFromChange(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sd-dur">Default mins</Label>
              <Input
                id="sd-dur"
                type="number"
                min={5}
                step={5}
                value={defaultDur}
                onChange={(e) => setDefaultDur(Number(e.target.value) || 45)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Type (applies to all)</Label>
            <Select value={type} onValueChange={(v) => setType(v as AppointmentType)}>
              <SelectTrigger className="sm:w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(APPOINTMENT_TYPE_LABEL).map(([v, label]) => (
                  <SelectItem key={v} value={v}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Patient picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Add patients</Label>
              <span className="text-xs text-muted-foreground">
                {filtered.length} available · {sel.length} added
              </span>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search patients…" className="pl-9" />
            </div>
            <div className="max-h-40 overflow-y-auto rounded-lg border p-1">
              {filtered.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  {patients.length === 0
                    ? "No active patients yet."
                    : q
                      ? "No matches."
                      : "All patients added."}
                </p>
              ) : (
                filtered.map((p) => {
                  const isSkipped = skippedForDate.has(p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => add(p)}
                      disabled={isSkipped}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                    >
                      {isSkipped ? (
                        <X className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <Plus className="h-4 w-4 text-primary" />
                      )}
                      <span className={isSkipped ? "text-muted-foreground" : ""}>{p.full_name}</span>
                      {isSkipped ? (
                        <span className="ml-auto rounded-full bg-warning/15 px-2 py-0.5 text-xs text-warning">
                          Skipped this day
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
            {filtered.length > 1 ? (
              <Button type="button" variant="ghost" size="sm" onClick={addAll}>
                <Plus className="h-4 w-4" /> Add all ({filtered.length})
              </Button>
            ) : null}
          </div>

          {/* Selected list */}
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {sel.length === 0 ? (
              <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
                No patients added yet.
              </p>
            ) : (
              sel.map((s, idx) => (
                <div key={s.id} className="flex items-center gap-2 rounded-lg border p-2.5">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</span>
                  <Input
                    type="time"
                    value={s.time}
                    onChange={(e) => setRowTime(idx, e.target.value)}
                    className="w-28"
                    aria-label={`${s.name} start time`}
                  />
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      min={5}
                      step={5}
                      value={s.duration}
                      onChange={(e) => setRowDuration(idx, Number(e.target.value) || 0)}
                      className="w-20"
                      aria-label={`${s.name} minutes`}
                    />
                    <span className="text-xs text-muted-foreground">min</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove"
                    onClick={() => setSel((prev) => restack(prev.filter((_, i) => i !== idx), startFrom))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Schedule {sel.length > 0 ? `(${sel.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
