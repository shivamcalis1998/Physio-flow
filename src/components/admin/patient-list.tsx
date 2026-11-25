"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, SkipForward, Loader2, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TreatmentStatusBadge } from "@/components/shared/status-badge";
import { PatientActions } from "@/components/admin/patient-actions";
import { PersonAvatar } from "@/components/shared/person-avatar";
import { toast } from "@/components/ui/sonner";
import { markProgramDaysBulk } from "@/lib/actions/programs";
import { ageFromDob, formatDate } from "@/lib/utils";
import type { Patient } from "@/lib/supabase/database.types";

type PatientRow = Patient & { profile: { avatar_url: string | null } | null };

export interface PatientListItem {
  patient: PatientRow;
  completed: number;
  program: { id: string; current_day: number } | null;
}

export function PatientList({ items }: { items: PatientListItem[] }) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [action, setAction] = React.useState<"completed" | "skipped" | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // How many selected patients actually have an active program to mark.
  const selectedWithProgram = React.useMemo(
    () => items.filter((it) => selected.has(it.patient.id) && it.program != null).length,
    [items, selected]
  );

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allSelected = items.length > 0 && selected.size === items.length;
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(items.map((it) => it.patient.id)));

  const clear = () => setSelected(new Set());

  async function runBulk() {
    if (!action) return;
    const chosen = items.filter((it) => selected.has(it.patient.id));
    const batch = chosen
      .filter((it) => it.program)
      .map((it) => ({ programId: it.program!.id, patientId: it.patient.id }));
    const noProgram = chosen.length - batch.length;
    if (batch.length === 0) {
      toast.error("None of the selected patients have an active program to mark.");
      setAction(null);
      return;
    }
    setBusy(true);
    const res = await markProgramDaysBulk(batch, action, note.trim() || undefined);
    setBusy(false);
    setAction(null);
    setNote("");
    if (res.completed > 0) {
      const extra = res.failed.length + noProgram;
      toast.success(
        `${res.completed} patient${res.completed > 1 ? "s" : ""} marked ${action}` +
          (extra ? ` · ${extra} skipped` : "")
      );
    } else if (res.failed.length) {
      toast.error(res.failed[0].error);
    }
    clear();
    router.refresh();
  }

  const selectedCount = selected.size;

  return (
    <>
      {/* Sticky selection bar — pinned to the top of the list, visible at once */}
      {selectedCount > 0 ? (
        <div className="sticky top-2 z-30 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 shadow-soft backdrop-blur">
          <button
            type="button"
            onClick={clear}
            aria-label="Clear selection"
            className="rounded-md p-1.5 hover:bg-background/60"
          >
            <X className="h-4 w-4" />
          </button>
          <span className="text-sm font-medium">
            {selectedCount} selected
            {selectedWithProgram < selectedCount ? (
              <span className="font-normal text-muted-foreground">
                {" "}· {selectedWithProgram} markable
              </span>
            ) : null}
          </span>
          <div className="ml-auto flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAction("skipped")}
              disabled={busy || selectedWithProgram === 0}
            >
              <SkipForward className="h-4 w-4" /> Skip
            </Button>
            <Button
              size="sm"
              onClick={() => setAction("completed")}
              disabled={busy || selectedWithProgram === 0}
            >
              <CheckCircle2 className="h-4 w-4" /> Complete
            </Button>
          </div>
        </div>
      ) : null}

      {/* Mobile: card list (no horizontal scroll) */}
      <div className="space-y-2 md:hidden">
        {items.length ? (
          <label className="flex items-center gap-2 px-1 text-xs font-medium text-muted-foreground">
            <Checkbox
              checked={allSelected}
              onCheckedChange={toggleAll}
              aria-label="Select all patients"
            />
            Select today&apos;s sessions ({items.length})
          </label>
        ) : null}
        {items.map((it) => {
          const p = it.patient;
          const isSel = selected.has(p.id);
          return (
            <Card
              key={p.id}
              className={`p-3 ${isSel ? "border-primary ring-1 ring-primary/30" : ""}`}
            >
              <div className="flex items-center gap-2.5">
                <Checkbox
                  checked={isSel}
                  onCheckedChange={() => toggle(p.id)}
                  aria-label={`Select ${p.full_name}`}
                />
                <Link
                  href={`/admin/patients/${p.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3 font-medium hover:text-primary"
                >
                  <PersonAvatar name={p.full_name} avatarUrl={p.profile?.avatar_url} />
                  <div className="min-w-0">
                    <p className="truncate">{p.full_name}</p>
                    <p className="truncate text-xs font-normal text-muted-foreground">
                      <span className="font-mono">{p.patient_code}</span>
                      {" · "}
                      <span className="font-semibold text-success">{it.completed}</span> sessions
                      {it.program ? ` · Day ${it.program.current_day}` : ""}
                      {p.profile_id ? " · Portal" : ""}
                    </p>
                  </div>
                </Link>
                <TreatmentStatusBadge status={p.treatment_status} />
                <PatientActions patient={p} program={it.program} />
              </div>
              {p.diagnosis ? (
                <div className="mt-2 pl-6">
                  <Badge variant="muted">{p.diagnosis}</Badge>
                </div>
              ) : null}
            </Card>
          );
        })}
      </div>

      {/* Desktop: table */}
      <Card className="hidden overflow-hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                {items.length ? (
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={toggleAll}
                    aria-label="Select all patients"
                  />
                ) : null}
              </TableHead>
              <TableHead>Patient</TableHead>
              <TableHead>ID</TableHead>
              <TableHead className="hidden md:table-cell">Diagnosis</TableHead>
              <TableHead className="hidden lg:table-cell">Age</TableHead>
              <TableHead>Sessions</TableHead>
              <TableHead className="hidden sm:table-cell">Registered</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-10"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((it) => {
              const p = it.patient;
              const age = ageFromDob(p.date_of_birth);
              const isSel = selected.has(p.id);
              return (
                <TableRow key={p.id} className={isSel ? "bg-primary/5" : ""}>
                  <TableCell>
                    <Checkbox
                      checked={isSel}
                      onCheckedChange={() => toggle(p.id)}
                      aria-label={`Select ${p.full_name}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/admin/patients/${p.id}`}
                      className="flex items-center gap-3 font-medium hover:text-primary"
                    >
                      <PersonAvatar name={p.full_name} avatarUrl={p.profile?.avatar_url} />
                      <span className="min-w-0">
                        <span className="block truncate">{p.full_name}</span>
                        {p.profile_id ? (
                          <span className="text-xs font-normal text-success">Portal active</span>
                        ) : (
                          <span className="text-xs font-normal text-muted-foreground">
                            No portal login
                          </span>
                        )}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {p.patient_code}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {p.diagnosis ? (
                      <Badge variant="muted">{p.diagnosis}</Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {age != null ? `${age} yrs` : "—"}
                  </TableCell>
                  <TableCell>
                    <span className="font-semibold text-success">{it.completed}</span>
                    <span className="text-xs text-muted-foreground"> done</span>
                    {it.program ? (
                      <span className="block text-xs text-muted-foreground">
                        Day {it.program.current_day}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground">
                    {formatDate(p.registration_date)}
                  </TableCell>
                  <TableCell>
                    <TreatmentStatusBadge status={p.treatment_status} />
                  </TableCell>
                  <TableCell>
                    <PatientActions patient={p} program={it.program} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {/* Confirm dialog with optional shared note */}
      <Dialog open={action != null} onOpenChange={(o) => !o && setAction(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Mark {selectedWithProgram} patient{selectedWithProgram > 1 ? "s" : ""}{" "}
              {action === "completed" ? "completed" : "skipped"} for today
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              This logs today&apos;s day for each selected patient and advances them to the next
              day. A patient already logged today is skipped automatically.
            </p>
            <Textarea
              rows={2}
              placeholder="Optional note added to each day…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={runBulk} disabled={busy}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : action === "completed" ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <SkipForward className="h-4 w-4" />
              )}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
