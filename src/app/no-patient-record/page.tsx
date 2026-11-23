import { HeartPulse } from "lucide-react";
import { signOut } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";

export const dynamic = "force-dynamic";

export default function NoPatientRecordPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <Logo className="mb-8" />
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/12 text-primary">
        <HeartPulse className="h-7 w-7" />
      </div>
      <h1 className="mt-6 font-display text-2xl font-semibold">Account not linked yet</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        Your login is active, but it isn&apos;t connected to a patient record yet. Please contact
        the clinic so Khushboo can finish setting up your portal.
      </p>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </div>
  );
}
