import * as React from "react";
import { Logo } from "@/components/brand/logo";
import { Activity, HeartPulse, ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, white 1px, transparent 1px), radial-gradient(circle at 80% 60%, white 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div className="relative">
          <Logo className="[&_span:last-child]:text-primary-foreground [&_span_span]:text-primary-foreground/80" />
        </div>
        <div className="relative max-w-md space-y-6">
          <h1 className="font-display text-4xl font-semibold leading-tight">
            A calmer way to run your physiotherapy practice.
          </h1>
          <p className="text-primary-foreground/80">
            Manage patients, appointments, treatment sessions, exercise programs and
            progress — all in one warm, focused workspace.
          </p>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-3">
              <HeartPulse className="h-5 w-5" /> Personalised rehabilitation plans
            </li>
            <li className="flex items-center gap-3">
              <Activity className="h-5 w-5" /> Visual progress &amp; recovery tracking
            </li>
            <li className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5" /> Private, secure patient portals
            </li>
          </ul>
        </div>
        <p className="relative text-xs text-primary-foreground/70">
          © {new Date().getFullYear()} PhysioFlow. Built for Khushboo&apos;s practice.
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
