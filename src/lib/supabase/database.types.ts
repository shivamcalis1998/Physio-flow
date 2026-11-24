/**
 * PhysioFlow database types.
 *
 * Hand-maintained to mirror supabase/migrations. Once you have the Supabase CLI
 * linked you can regenerate the authoritative version with:
 *   npm run db:types
 * (which runs `supabase gen types typescript --local`).
 */

export type AppRole = "admin" | "patient";
export type TreatmentStatus = "active" | "inactive" | "completed" | "archived";
export type AppointmentType =
  | "initial_assessment"
  | "follow_up"
  | "treatment"
  | "review"
  | "teleconsult";
export type AppointmentStatus =
  | "scheduled"
  | "completed"
  | "cancelled"
  | "missed"
  | "rescheduled";
export type PlanStatus = "active" | "completed" | "paused" | "cancelled";
export type CompletionStatus = "done" | "partial" | "skipped";
export type DifficultyLevel = "beginner" | "intermediate" | "advanced";
export type MediaType = "none" | "image" | "video";
export type ProgressMetric =
  | "pain"
  | "rom"
  | "strength"
  | "balance"
  | "mobility"
  | "walking"
  | "function";
export type ReminderType =
  | "appointment"
  | "follow_up"
  | "missed"
  | "inactivity"
  | "plan_review"
  | "documentation"
  | "reassessment"
  | "custom";
export type ReminderStatus = "pending" | "done" | "dismissed";
export type RequestStatus = "new" | "contacted" | "scheduled" | "declined";
export type ProgramStatus = "active" | "completed" | "cancelled";
export type DayStatus = "completed" | "skipped";
export type NotificationType =
  | "appointment_reminder"
  | "exercise_reminder"
  | "follow_up"
  | "new_plan"
  | "reassessment"
  | "system";

export interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  user_id: string;
  role: AppRole;
  created_at: string;
}

export interface Patient {
  id: string;
  patient_code: string | null;
  profile_id: string | null;
  full_name: string;
  date_of_birth: string | null;
  gender: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  latitude: number | null;
  longitude: number | null;
  medical_history: string | null;
  previous_surgeries: string | null;
  previous_injuries: string | null;
  diagnosis: string | null;
  main_complaint: string | null;
  pain_location: string | null;
  initial_pain_score: number | null;
  planned_sessions: number | null;
  day_rate: number | null;
  registration_date: string;
  treatment_status: TreatmentStatus;
  accepted: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Appointment {
  id: string;
  patient_id: string;
  starts_at: string;
  ends_at: string;
  type: AppointmentType;
  status: AppointmentStatus;
  notes: string | null;
  google_event_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TreatmentSession {
  id: string;
  patient_id: string;
  appointment_id: string | null;
  session_date: string;
  session_number: number | null;
  subjective: string | null;
  objective: string | null;
  pain_score: number | null;
  rom: string | null;
  muscle_strength: string | null;
  exercises_performed: string | null;
  sets_reps: string | null;
  manual_therapy: string | null;
  modalities: string | null;
  patient_response: string | null;
  observations: string | null;
  improvements: string | null;
  next_plan: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClinicalAssessment {
  id: string;
  patient_id: string;
  assessment_date: string;
  is_initial: boolean;
  pain_score: number | null;
  rom: Record<string, unknown> | null;
  muscle_strength: Record<string, unknown> | null;
  balance_score: number | null;
  mobility_score: number | null;
  walking_ability: string | null;
  functional_score: number | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface ProgressRecord {
  id: string;
  patient_id: string;
  recorded_on: string;
  metric: ProgressMetric;
  value: number;
  unit: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface ExerciseCategory {
  id: string;
  name: string;
  sort: number;
}

export interface Exercise {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  instructions: string | null;
  target_muscles: string | null;
  starting_position: string | null;
  default_sets: number | null;
  default_reps: number | null;
  default_duration: string | null;
  default_frequency: string | null;
  precautions: string | null;
  media_url: string | null;
  media_type: MediaType;
  difficulty: DifficultyLevel;
  is_custom: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExercisePlan {
  id: string;
  patient_id: string;
  title: string;
  notes: string | null;
  start_date: string | null;
  end_date: string | null;
  status: PlanStatus;
  published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExercisePlanItem {
  id: string;
  plan_id: string;
  exercise_id: string | null;
  sets: number | null;
  reps: number | null;
  duration: string | null;
  frequency: string | null;
  instructions: string | null;
  sort_order: number;
  created_at: string;
}

export interface ExerciseCompletion {
  id: string;
  plan_item_id: string;
  patient_id: string;
  completed_on: string;
  status: CompletionStatus;
  difficulty_feedback: number | null;
  discomfort: number | null;
  notes: string | null;
  created_at: string;
}

export interface Reminder {
  id: string;
  patient_id: string | null;
  type: ReminderType;
  title: string;
  message: string | null;
  due_at: string | null;
  status: ReminderStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationRow {
  id: string;
  recipient_id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface PatientDocument {
  id: string;
  patient_id: string;
  uploaded_by: string | null;
  file_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  category: string | null;
  is_shared: boolean;
  created_at: string;
}

export interface SharedReport {
  id: string;
  patient_id: string;
  title: string;
  type: string | null;
  file_path: string | null;
  is_shared: boolean;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface AppointmentRequest {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  preferred_date: string | null;
  preferred_time: string | null;
  reason: string | null;
  source: string | null;
  status: RequestStatus;
  admin_notes: string | null;
  converted_patient_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TreatmentProgram {
  id: string;
  patient_id: string;
  request_id: string | null;
  title: string;
  notes: string | null;
  status: ProgramStatus;
  current_day: number;
  started_on: string;
  completed_on: string | null;
  skip_requested_day: number | null;
  skip_request_note: string | null;
  skip_requested_at: string | null;
  skip_requested_date: string | null;
  skip_requested_to: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProgramExercise {
  id: string;
  program_id: string;
  exercise_id: string | null;
  sets: number | null;
  reps: number | null;
  duration: string | null;
  frequency: string | null;
  instructions: string | null;
  sort_order: number;
  created_at: string;
}

export interface ProgramDay {
  id: string;
  program_id: string;
  day_number: number;
  status: DayStatus;
  performed_on: string;
  started_at: string | null;
  ended_at: string | null;
  notes: string | null;
  marked_by: string | null;
  created_at: string;
}

export interface PracticeSettings {
  id: boolean;
  therapist_name: string | null;
  qualifications: string | null;
  clinic_name: string | null;
  clinic_address: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  working_hours: Record<string, unknown> | null;
  default_appointment_mins: number;
  notification_prefs: Record<string, unknown> | null;
  logo_url: string | null;
  updated_at: string;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
}

export type BodyView = "front" | "back";
export type BodySide = "left" | "right" | "central";

export interface BodyMapAssessment {
  id: string;
  patient_id: string;
  assessment_date: string;
  summary: string | null;
  created_by: string | null;
  created_at: string;
}

export interface BodyMapPoint {
  id: string;
  assessment_id: string;
  region: string;
  side: BodySide;
  body_view: BodyView;
  pain_score: number | null;
  pain_type: string | null;
  note: string | null;
  pos_x: number | null;
  pos_y: number | null;
  structure_id: string | null;
  structure_name: string | null;
  condition: string | null;
  created_at: string;
}

/** Minimal Database shape consumed by the typed Supabase client. */
type Row<T> = T;
type Insert<T> = Partial<T>;
type Update<T> = Partial<T>;
function table<T>() {
  return {} as { Row: Row<T>; Insert: Insert<T>; Update: Update<T> };
}
export type Database = {
  public: {
    Tables: {
      profiles: ReturnType<typeof table<Profile>>;
      user_roles: ReturnType<typeof table<UserRole>>;
      patients: ReturnType<typeof table<Patient>>;
      appointments: ReturnType<typeof table<Appointment>>;
      treatment_sessions: ReturnType<typeof table<TreatmentSession>>;
      clinical_assessments: ReturnType<typeof table<ClinicalAssessment>>;
      progress_records: ReturnType<typeof table<ProgressRecord>>;
      exercise_categories: ReturnType<typeof table<ExerciseCategory>>;
      exercise_library: ReturnType<typeof table<Exercise>>;
      patient_exercise_plans: ReturnType<typeof table<ExercisePlan>>;
      exercise_plan_items: ReturnType<typeof table<ExercisePlanItem>>;
      exercise_completion_records: ReturnType<typeof table<ExerciseCompletion>>;
      reminders: ReturnType<typeof table<Reminder>>;
      notifications: ReturnType<typeof table<NotificationRow>>;
      patient_documents: ReturnType<typeof table<PatientDocument>>;
      shared_reports: ReturnType<typeof table<SharedReport>>;
      appointment_requests: ReturnType<typeof table<AppointmentRequest>>;
      treatment_programs: ReturnType<typeof table<TreatmentProgram>>;
      program_exercises: ReturnType<typeof table<ProgramExercise>>;
      program_days: ReturnType<typeof table<ProgramDay>>;
      practice_settings: ReturnType<typeof table<PracticeSettings>>;
      push_subscriptions: ReturnType<typeof table<PushSubscriptionRow>>;
      body_map_assessments: ReturnType<typeof table<BodyMapAssessment>>;
      body_map_points: ReturnType<typeof table<BodyMapPoint>>;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      app_role: AppRole;
    };
  };
};
