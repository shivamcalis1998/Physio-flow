import * as React from "react";
import type { Metadata } from "next";
import { SetPasswordForm } from "@/components/auth/set-password-form";

export const metadata: Metadata = { title: "Set up your account" };

export default function SetupAccountPage() {
  return (
    <React.Suspense>
      <SetPasswordForm />
    </React.Suspense>
  );
}
