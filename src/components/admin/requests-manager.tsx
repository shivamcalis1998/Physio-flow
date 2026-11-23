"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Inbox,
  MessageCircle,
  Phone,
  Mail,
  MapPin,
  UserPlus,
  Check,
  X,
  Trash2,
  Loader2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { toast } from "@/components/ui/sonner";
import { updateRequestStatus, deleteRequest } from "@/lib/actions/requests";
import { acceptRequestAndStartProgram } from "@/lib/actions/programs";
import { whatsappLink, telLink, mailtoLink, mapsLink } from "@/lib/contact";
import { offerWhatsApp } from "@/lib/whatsapp-toast";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { AppointmentRequest, RequestStatus } from "@/lib/supabase/database.types";

const statusVariant: Record<RequestStatus, React.ComponentProps<typeof Badge>["variant"]> = {
  new: "warning",
  contacted: "info",
  scheduled: "success",
  declined: "muted",
};

function RequestCard({
  request,
  therapist,
}: {
  request: AppointmentRequest;
  therapist: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);

  const wa = whatsappLink(
    request.phone,
    `Hi ${request.full_name}, this is ${therapist} from the physiotherapy clinic regarding your appointment request.`
  );
  const maps = mapsLink(request.latitude, request.longitude, request.address);

  async function run(fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, msg: string) {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (res.ok) {
      const data = res.data as
        | { patientId?: string; whatsappPhone?: string | null; whatsappMessage?: string }
        | undefined;
      if (data?.whatsappPhone && data.whatsappMessage) {
        offerWhatsApp(data.whatsappPhone, data.whatsappMessage, msg);
      } else {
        toast.success(msg);
      }
      if (data?.patientId) router.push(`/admin/patients/${data.patientId}`);
      else router.refresh();
    } else {
      toast.error(res.error ?? "Failed");
    }
  }

  return (
    <Card className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{request.full_name}</p>
            <Badge variant={statusVariant[request.status]}>{request.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {request.phone}
            {request.email ? ` · ${request.email}` : ""}
          </p>
          {(request.preferred_date || request.preferred_time) && (
            <p className="mt-1 text-sm">
              Prefers: {request.preferred_date ? formatDate(request.preferred_date) : ""}{" "}
              {request.preferred_time ?? ""}
            </p>
          )}
          {request.reason ? <p className="mt-1 text-sm">{request.reason}</p> : null}
          {request.address || maps ? (
            <p className="mt-1 inline-flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5" /> {request.address ?? "GPS location shared"}
            </p>
          ) : null}
          <p className="mt-1 text-xs text-muted-foreground">
            Received {formatDateTime(request.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:shrink-0">
          {wa ? (
            <Button asChild variant="outline" size="sm">
              <a href={wa} target="_blank" rel="noreferrer">
                <MessageCircle className="h-4 w-4 text-success" /> WhatsApp
              </a>
            </Button>
          ) : null}
          {request.phone ? (
            <Button asChild variant="outline" size="icon" aria-label="Call">
              <a href={telLink(request.phone)!}>
                <Phone className="h-4 w-4" />
              </a>
            </Button>
          ) : null}
          {request.email ? (
            <Button asChild variant="outline" size="icon" aria-label="Email">
              <a href={mailtoLink(request.email, "Your appointment request")!}>
                <Mail className="h-4 w-4" />
              </a>
            </Button>
          ) : null}
          {maps ? (
            <Button asChild variant="outline" size="sm">
              <a href={maps} target="_blank" rel="noreferrer">
                <MapPin className="h-4 w-4 text-info" /> Map
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
        {!request.converted_patient_id ? (
          <Button
            size="sm"
            disabled={busy}
            onClick={() =>
              run(() => acceptRequestAndStartProgram(request.id), "Accepted — program started")
            }
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Accept &amp; start program
          </Button>
        ) : (
          <Button asChild size="sm" variant="secondary">
            <a href={`/admin/patients/${request.converted_patient_id}`}>View patient</a>
          </Button>
        )}
        {request.status === "new" ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => run(() => updateRequestStatus(request.id, "contacted"), "Marked contacted")}
          >
            <Check className="h-4 w-4" /> Mark contacted
          </Button>
        ) : null}
        {request.status !== "declined" ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => run(() => updateRequestStatus(request.id, "declined"), "Declined")}
          >
            <X className="h-4 w-4" /> Decline
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto text-destructive"
          aria-label="Delete"
          onClick={() => setDelOpen(true)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        title="Delete this request?"
        description="This permanently removes the appointment request."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => run(() => deleteRequest(request.id), "Deleted")}
      />
    </Card>
  );
}

export function RequestsManager({
  requests,
  therapist,
}: {
  requests: AppointmentRequest[];
  therapist: string;
}) {
  const active = requests.filter((r) => r.status === "new" || r.status === "contacted");
  const closed = requests.filter((r) => r.status === "scheduled" || r.status === "declined");

  const list = (items: AppointmentRequest[], empty: string) =>
    items.length === 0 ? (
      <EmptyState icon={Inbox} title={empty} />
    ) : (
      <div className="space-y-3">
        {items.map((r) => (
          <RequestCard key={r.id} request={r} therapist={therapist} />
        ))}
      </div>
    );

  return (
    <Tabs defaultValue="active">
      <TabsList>
        <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
        <TabsTrigger value="closed">Closed ({closed.length})</TabsTrigger>
      </TabsList>
      <TabsContent value="active">{list(active, "No new requests")}</TabsContent>
      <TabsContent value="closed">{list(closed, "Nothing closed yet")}</TabsContent>
    </Tabs>
  );
}
