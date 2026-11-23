import type { Metadata } from "next";
import { Phone, Mail, MessageCircle, Clock, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/brand/logo";
import { BookingForm } from "@/components/booking/booking-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { whatsappLink, telLink, mailtoLink } from "@/lib/contact";
import type { PracticeSettings } from "@/lib/supabase/database.types";

export const metadata: Metadata = {
  title: "Book an appointment",
  description: "Request a physiotherapy appointment.",
};

export const dynamic = "force-dynamic";

export default async function BookPage() {
  const supabase = createClient();
  const { data } = await supabase.from("practice_settings").select("*").maybeSingle();
  const s = (data as PracticeSettings) ?? null;

  const clinicName = s?.clinic_name ?? process.env.NEXT_PUBLIC_PRACTICE_NAME ?? "PhysioFlow";
  const therapist = s?.therapist_name ?? process.env.NEXT_PUBLIC_PRACTICE_THERAPIST ?? "Khushboo";
  const phone = s?.contact_phone ?? null;
  const email = s?.contact_email ?? null;
  const hours = (s?.working_hours as { note?: string } | null)?.note ?? null;
  const address = s?.clinic_address ?? null;

  const wa = whatsappLink(phone, `Hi ${therapist}, I'd like to book a physiotherapy appointment.`);

  return (
    <div className="min-h-screen bg-background">
      <header className="flex h-16 items-center justify-between border-b px-6">
        <Logo />
        <ThemeToggle />
      </header>

      <main className="mx-auto grid max-w-5xl gap-10 px-6 py-12 lg:grid-cols-2">
        {/* Intro + contact */}
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Book your physiotherapy appointment
          </h1>
          <p className="mt-3 text-muted-foreground">
            Fill in the form and {therapist} will get back to you to confirm a time. Prefer to
            reach out directly? Use the options below.
          </p>

          <div className="mt-6 space-y-3">
            {wa ? (
              <Button asChild variant="outline" className="w-full justify-start gap-3">
                <a href={wa} target="_blank" rel="noreferrer">
                  <MessageCircle className="h-4 w-4 text-success" /> Message on WhatsApp
                </a>
              </Button>
            ) : null}
            {phone ? (
              <Button asChild variant="outline" className="w-full justify-start gap-3">
                <a href={telLink(phone)!}>
                  <Phone className="h-4 w-4 text-primary" /> Call {phone}
                </a>
              </Button>
            ) : null}
            {email ? (
              <Button asChild variant="outline" className="w-full justify-start gap-3">
                <a href={mailtoLink(email, "Appointment enquiry")!}>
                  <Mail className="h-4 w-4 text-primary" /> {email}
                </a>
              </Button>
            ) : null}
          </div>

          <div className="mt-6 space-y-2 text-sm text-muted-foreground">
            {hours ? (
              <p className="flex items-center gap-2">
                <Clock className="h-4 w-4" /> {hours}
              </p>
            ) : null}
            {address ? (
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4" /> {address}
              </p>
            ) : null}
          </div>

          <p className="mt-8 text-sm text-muted-foreground">
            Already a patient?{" "}
            <a href="/login" className="font-medium text-primary hover:underline">
              Sign in to your portal
            </a>
          </p>
        </div>

        {/* Form */}
        <div>
          <BookingForm />
        </div>
      </main>
    </div>
  );
}
