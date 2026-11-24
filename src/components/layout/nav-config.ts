import {
  LayoutDashboard,
  Users,
  CalendarDays,
  ClipboardList,
  Dumbbell,
  Activity,
  BellRing,
  FileText,
  Settings,
  HeartPulse,
  CalendarCheck,
  Inbox,
  PersonStanding,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Match exactly (for index routes) instead of prefix match. */
  exact?: boolean;
}

export const adminNav: NavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard, exact: true },
  { label: "Patients", href: "/admin/patients", icon: Users },
  { label: "Requests", href: "/admin/requests", icon: Inbox },
  { label: "Appointments", href: "/admin/appointments", icon: CalendarDays },
  { label: "Daily Planner", href: "/admin/planner", icon: ClipboardList },
  { label: "Exercise Library", href: "/admin/exercises", icon: Dumbbell },
  { label: "Anatomy Explorer", href: "/admin/anatomy", icon: PersonStanding },
  { label: "Reminders", href: "/admin/reminders", icon: BellRing },
  { label: "Reports", href: "/admin/reports", icon: FileText },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

export const patientNav: NavItem[] = [
  { label: "Dashboard", href: "/portal", icon: LayoutDashboard, exact: true },
  { label: "My Condition", href: "/portal/condition", icon: PersonStanding },
  { label: "My Exercises", href: "/portal/exercises", icon: Dumbbell },
  { label: "Appointments", href: "/portal/appointments", icon: CalendarCheck },
  { label: "My Progress", href: "/portal/progress", icon: Activity },
  { label: "Treatment Plan", href: "/portal/plan", icon: HeartPulse },
  { label: "Notifications", href: "/portal/notifications", icon: BellRing },
];
