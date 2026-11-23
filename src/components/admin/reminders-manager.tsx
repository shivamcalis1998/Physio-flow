"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Loader2,
  CheckCircle2,
  X,
  Trash2,
  BellRing,
  Clock,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { toast } from "@/components/ui/sonner";
import {
  createReminder,
  setReminderStatus,
  deleteReminder,
  type ReminderInput,
} from "@/lib/actions/reminders";
import { formatDateTime } from "@/lib/utils";
import type { Reminder, ReminderStatus } from "@/lib/supabase/database.types";

interface PatientOption {
  id: string;
  full_name: string;
}

const TYPE_LABEL: Record<string, string> = {
  appointment: "Appointment",
  follow_up: "Follow-up",
  missed: "Missed visit",
  inactivity: "Inactivity",
  plan_review: "Plan review",
  documentation: "Documentation",
  reassessment: "Reassessment",
  custom: "Custom",
};

function AddReminderDialog({ patients }: { patients: PatientOption[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState<ReminderInput>({
    type: "follow_up",
    title: "",
    message: "",
    due_at: "",
    patient_id: "",
    notify_patient: false,
  });

  function set<K extends keyof ReminderInput>(k: K, v: ReminderInput[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function save() {
    setSaving(true);
    const res = await createReminder(form);
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error ?? "Could not save");
      return;
    }
    toast.success("Reminder created");
    setOpen(false);
    setForm({ type: "follow_up", title: "", message: "", due_at: "", patient_id: "", notify_patient: false });
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> New reminder
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New reminder</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="r-title">Title *</Label>
            <Input id="r-title" value={form.title} onChange={(e) => set("title", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={form.type} onValueChange={(v) => set("type", v as ReminderInput["type"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TYPE_LABEL).map(([v, label]) => (
                    <SelectItem key={v} value={v}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-due">Due</Label>
              <Input
                id="r-due"
                type="datetime-local"
                value={form.due_at as string}
                onChange={(e) => set("due_at", e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Patient (optional)</Label>
            <Select
              value={(form.patient_id as string) || "none"}
              onValueChange={(v) => set("patient_id", v === "none" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="No patient" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No patient</SelectItem>
                {patients.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-msg">Message</Label>
            <Textarea
              id="r-msg"
              rows={2}
              value={form.message as string}
              onChange={(e) => set("message", e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-secondary/40 px-4 py-3">
            <div>
              <p className="text-sm font-medium">Also notify the patient</p>
              <p className="text-xs text-muted-foreground">
                Sends an in-app notification if they have a portal login.
              </p>
            </div>
            <Switch
              checked={Boolean(form.notify_patient)}
              onCheckedChange={(v) => set("notify_patient", v)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !form.title}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReminderCard({ reminder }: { reminder: Reminder }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  async function act(fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (res.ok) {
      toast.success(msg);
      router.refresh();
    } else toast.error(res.error ?? "Failed");
  }

  const overdue =
    reminder.due_at && reminder.status === "pending" && new Date(reminder.due_at) < new Date();

  return (
    <Card className="flex items-start gap-3 p-4">
      <div className="mt-0.5">
        <BellRing className="h-4 w-4 text-warning" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium">{reminder.title}</p>
          <Badge variant="muted">{TYPE_LABEL[reminder.type]}</Badge>
          {overdue ? <Badge variant="destructive">Overdue</Badge> : null}
        </div>
        {reminder.message ? (
          <p className="mt-1 text-sm text-muted-foreground">{reminder.message}</p>
        ) : null}
        {reminder.due_at ? (
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" /> {formatDateTime(reminder.due_at)}
          </p>
        ) : null}
      </div>
      {reminder.status === "pending" ? (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            disabled={busy}
            aria-label="Mark done"
            onClick={() => act(() => setReminderStatus(reminder.id, "done"), "Marked done")}
          >
            <CheckCircle2 className="h-4 w-4 text-success" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={busy}
            aria-label="Dismiss"
            onClick={() => act(() => setReminderStatus(reminder.id, "dismissed"), "Dismissed")}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          disabled={busy}
          aria-label="Delete"
          onClick={() => act(() => deleteReminder(reminder.id), "Deleted")}
        >
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      )}
    </Card>
  );
}

export function RemindersManager({
  reminders,
  patients,
}: {
  reminders: Reminder[];
  patients: PatientOption[];
}) {
  const pending = reminders.filter((r) => r.status === "pending");
  const done = reminders.filter((r) => r.status !== "pending");

  const section = (items: Reminder[], emptyMsg: string) =>
    items.length === 0 ? (
      <EmptyState icon={BellRing} title={emptyMsg} />
    ) : (
      <div className="space-y-2">
        {items.map((r) => (
          <ReminderCard key={r.id} reminder={r} />
        ))}
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <AddReminderDialog patients={patients} />
      </div>
      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="done">Completed ({done.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="pending">{section(pending, "No pending reminders")}</TabsContent>
        <TabsContent value="done">{section(done, "Nothing completed yet")}</TabsContent>
      </Tabs>
    </div>
  );
}
