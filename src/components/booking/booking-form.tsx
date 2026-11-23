"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { Loader2, CheckCircle2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { submitAppointmentRequest, type BookingInput } from "@/lib/actions/requests";

export function BookingForm() {
  const [done, setDone] = React.useState(false);
  const [locating, setLocating] = React.useState(false);
  const [coords, setCoords] = React.useState<{ lat: number; lng: number } | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { isSubmitting, errors },
  } = useForm<BookingInput>();

  async function reverseGeocode(lat: number, lng: number) {
    try {
      // Free, no-key, CORS-friendly reverse geocoder.
      const res = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
      );
      if (!res.ok) return;
      const d = await res.json();
      const parts = [
        d.locality || d.city,
        d.principalSubdivision,
        d.countryName,
      ].filter(Boolean);
      const address = parts.join(", ");
      if (address) setValue("address", address, { shouldDirty: true });
    } catch {
      // Best-effort only — the coordinates are still saved.
    }
  }

  function shareLocation() {
    if (!navigator.geolocation) {
      toast.error("Location isn't supported on this device.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setValue("latitude", lat);
        setValue("longitude", lng);
        setCoords({ lat, lng });
        setLocating(false);
        toast.success("Location captured");
        void reverseGeocode(lat, lng);
      },
      () => {
        setLocating(false);
        toast.error("Couldn't get your location. You can type your address instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function onSubmit(values: BookingInput) {
    const res = await submitAppointmentRequest(values);
    if (!res.ok) {
      toast.error(res.error ?? "Could not send your request");
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-semibold">Request sent</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Thank you — the clinic will contact you soon to confirm your appointment.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-xl border bg-card p-6">
      <div className="space-y-1.5">
        <Label htmlFor="full_name">Your name *</Label>
        <Input id="full_name" {...register("full_name", { required: true })} />
        {errors.full_name ? (
          <p className="text-xs text-destructive">Please enter your name.</p>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone / WhatsApp *</Label>
          <Input id="phone" type="tel" {...register("phone", { required: true })} />
          {errors.phone ? (
            <p className="text-xs text-destructive">Please enter a phone number.</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" {...register("email")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="preferred_date">Preferred date</Label>
          <input type="hidden" {...register("preferred_date")} />
          <DatePicker
            value={watch("preferred_date")}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(v) => setValue("preferred_date", v, { shouldDirty: true })}
            placeholder="Preferred date"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="preferred_time">Preferred time</Label>
          <Input id="preferred_time" placeholder="e.g. morning, 5 PM" {...register("preferred_time")} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="address">Address</Label>
        <Textarea id="address" rows={2} placeholder="House / street / area, city" {...register("address")} />
        <input type="hidden" {...register("latitude")} />
        <input type="hidden" {...register("longitude")} />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={shareLocation}
          disabled={locating}
          className="mt-1"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <MapPin className={coords ? "h-4 w-4 text-success" : "h-4 w-4"} />
          )}
          {coords ? "Update my location" : "Share my current location"}
        </Button>
        {coords ? (
          <div className="mt-1 flex items-center gap-2 rounded-md bg-success/10 px-3 py-2 text-xs text-success">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="font-mono">
              {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`}
              target="_blank"
              rel="noreferrer"
              className="ml-auto font-medium underline"
            >
              View on map
            </a>
          </div>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reason">What would you like help with?</Label>
        <Textarea id="reason" rows={3} {...register("reason")} />
      </div>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Request appointment
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        We&apos;ll use your details only to contact you about your appointment.
      </p>
    </form>
  );
}
