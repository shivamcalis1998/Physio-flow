import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Compute age in whole years from a date-of-birth string (YYYY-MM-DD). */
export function ageFromDob(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "–";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? "")
    .join("");
}

/** Currency-free, locale-aware short date. */
export function formatDate(
  value: string | Date | null | undefined,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }
): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", opts).format(d);
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(d);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return `${formatDate(value)} · ${formatTime(value)}`;
}

/** Format a bare clock time string ("17:13" or "17:13:00") as "5:13 pm". */
export function formatClock(value: string | null | undefined): string {
  if (!value) return "";
  const m = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!m) return "";
  let h = Number(m[1]);
  const min = m[2];
  const ampm = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  return `${h}:${min} ${ampm}`;
}

/** Format a visit window as "5:13–6:11 pm" (empty string if neither is set). */
export function formatClockRange(
  start: string | null | undefined,
  end: string | null | undefined
): string {
  const s = formatClock(start);
  const e = formatClock(end);
  if (s && e) return `${s} – ${e}`;
  return s || e || "";
}

/** Minutes between two ISO timestamps. */
export function durationMinutes(start: string, end: string): number {
  return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
export function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}
export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Monday as the first day of the week. */
export function startOfWeek(d: Date): Date {
  const x = startOfDay(d);
  const day = (x.getDay() + 6) % 7; // 0 = Monday
  x.setDate(x.getDate() - day);
  return x;
}

export function weekDays(d: Date): Date[] {
  const start = startOfWeek(d);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** YYYY-MM-DD from a Date in local time (for date input values and links). */
export function toDateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 6x7 grid of days covering the month of `d` (Monday-aligned). */
export function monthMatrix(d: Date): Date[] {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** Human label maps for enums used across the UI. */
export const APPOINTMENT_TYPE_LABEL: Record<string, string> = {
  initial_assessment: "Initial Assessment",
  follow_up: "Follow-up",
  treatment: "Treatment",
  review: "Review",
  teleconsult: "Teleconsultation",
};

export const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  missed: "Missed",
  rescheduled: "Rescheduled",
};

export const TREATMENT_STATUS_LABEL: Record<string, string> = {
  active: "Active",
  inactive: "Inactive",
  completed: "Completed",
  archived: "Archived",
};

/**
 * Best-guess the exercise-library category from a free-text diagnosis, so the
 * session form can pre-filter relevant exercises. Returns a category id or null.
 */
export function guessCategoryFromDiagnosis(diagnosis: string | null | undefined): string | null {
  if (!diagnosis) return null;
  const d = diagnosis.toLowerCase();
  const rules: [RegExp, string][] = [
    [/\b(tkr|total knee|knee replacement)\b/, "tkr_rehab"],
    [/\bknee\b/, "knee_rehab"],
    [/\bhip\b/, "hip_rehab"],
    [/\b(shoulder|frozen|rotator)\b/, "shoulder_rehab"],
    [/\b(cervical|neck)\b/, "cervical_rehab"],
    [/\b(lumbar|low back|lower back)\b/, "lumbar_rehab"],
    [/\bback\b/, "back_pain"],
    [/\b(ankle|foot)\b/, "ankle_foot"],
    [/\b(stroke|paralysis|hemiplegia|paresis)\b/, "paralysis"],
    [/\b(neuro|parkinson|neuropathy)\b/, "neuro"],
    [/\bgait\b/, "gait"],
    [/\bbalance\b/, "balance"],
    [/\b(posture|postural)\b/, "posture"],
    [/\b(core|abdominal)\b/, "core"],
    [/\bpost[- ]?op\b/, "post_op"],
  ];
  for (const [re, cat] of rules) if (re.test(d)) return cat;
  return null;
}

/** Common electrotherapy / manual modalities for quick-add chips. */
export const COMMON_MODALITIES = [
  "TENS",
  "IFT",
  "Ultrasound",
  "Hot pack",
  "Cryotherapy",
  "Wax bath",
  "Exercise therapy",
  "Manual therapy",
];

export const METRIC_LABEL: Record<string, string> = {
  pain: "Pain score",
  rom: "Range of motion",
  strength: "Muscle strength",
  balance: "Balance",
  mobility: "Mobility",
  walking: "Walking ability",
  function: "Functional score",
};
