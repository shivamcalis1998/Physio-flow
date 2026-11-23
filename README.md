<!-- dummy change to test the commit → push → deploy flow -->

# PhysioFlow

A premium, production-oriented **physiotherapy practice management platform** — built for Khushboo, a physiotherapist, and her patients.

It has two separate experiences behind one login:

- **Admin dashboard** (Khushboo only) — patients, appointments, daily planner, treatment sessions, exercise library, prescriptions, progress tracking, reminders, reports and settings.
- **Patient portal** (each patient) — their exercises, appointments, progress, treatment plan and notifications.

> **Status:** The full application is implemented (frontend, backend, database schema, RLS, auth, PDF generation). It needs a Supabase project + environment variables to run against a live database. Live database functionality has **not** been verified end-to-end in this environment — see [Setup](#setup) and [Testing checklist](#testing-checklist).

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 14 (App Router), React 18, TypeScript |
| Styling | Tailwind CSS + a custom cream/sage design system |
| UI | shadcn/ui-style components (Radix primitives) |
| Backend | Next.js Server Actions + Route Handlers |
| Database | Supabase PostgreSQL |
| Auth | Supabase Auth (invite-based for patients) |
| Storage | Supabase Storage (private buckets) |
| Charts | Recharts |
| Forms | React Hook Form + Zod |
| PDFs | `@react-pdf/renderer` |
| Icons | lucide-react |
| Hosting | Vercel + Supabase |

## Design direction

Warm cream / off-white backgrounds, sage-green and muted-olive accents, soft beige surfaces, elegant serif display type (Fraunces) with Inter for body, rounded cards, soft shadows, light & dark modes, fully responsive (mobile-first — Khushboo can use it while treating patients).

---

## Project structure

```
supabase/
  migrations/
    0001_init.sql        # extensions, enums, tables, triggers, indexes
    0002_rls.sql         # Row Level Security policies + patient self-service RPC
    0003_storage.sql     # storage buckets + policies
  seed.sql               # exercise categories + starter exercise library
  config.toml            # local Supabase CLI config
scripts/
  bootstrap-admin.mjs    # create/elevate the single admin (Khushboo)
src/
  app/
    (auth)/              # login, setup-account, forgot-password (branded split layout)
    admin/               # admin dashboard + all admin modules (protected)
    portal/              # patient portal (protected)
    auth/callback/       # invite / recovery link handler
    no-patient-record/   # fallback for an unlinked patient login
  components/
    ui/                  # design-system primitives
    layout/              # app shell, sidebar, nav
    admin/ portal/ shared/ brand/ auth/
  lib/
    supabase/            # browser / server / admin clients, middleware, DB types
    actions/             # server actions (patients, appointments, sessions, …)
    validation/          # Zod schemas
    queries/             # server-side data loaders
    pdf/                 # @react-pdf document components
  middleware.ts          # session refresh + role-based route protection
```

---

## Setup

### 1. Prerequisites

- Node.js 18.18+ (tested on Node 22)
- A [Supabase](https://supabase.com) project (free tier is fine)
- (Optional) the [Supabase CLI](https://supabase.com/docs/guides/cli) for local development

### 2. Install

```bash
npm install
cp .env.example .env.local   # then fill in the values
```

### 3. Environment variables

Fill `.env.local` from your Supabase dashboard (**Project Settings → API**):

| Variable | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key | public |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key | **server only — never expose** |
| `ADMIN_EMAIL` | your choice | the single admin account (Khushboo) |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` locally | used for invite/reset links |
| `NEXT_PUBLIC_PRACTICE_NAME` / `NEXT_PUBLIC_PRACTICE_THERAPIST` | your choice | shown on PDFs/portal |

### 4. Database

Run the migrations and seed, in order. Two options:

**A — Supabase SQL editor (no CLI):** open each file and run it in order:
1. `supabase/migrations/0001_init.sql`
2. `supabase/migrations/0002_rls.sql`
3. `supabase/migrations/0003_storage.sql`
4. `supabase/seed.sql`

**B — Supabase CLI:**
```bash
supabase link --project-ref <your-ref>
supabase db push          # applies migrations/*.sql
# then run seed.sql via the SQL editor or:
psql "$DATABASE_URL" -f supabase/seed.sql
```

For a **fully local** stack:
```bash
supabase start            # boots local Postgres/Auth/Storage/Studio
supabase db reset         # runs migrations + seed.sql
```

### 5. Create the admin (Khushboo)

The platform allows **exactly one admin**. Bootstrap it with the service-role key:

```bash
# PowerShell
$env:ADMIN_PASSWORD="a-strong-password"   # optional; omit to send an email invite instead
node scripts/bootstrap-admin.mjs
```

The script (loads `.env.local` automatically):
1. creates the admin auth user (or finds the existing one),
2. ensures a profile row,
3. sets their role to `admin` in `user_roles`,
4. **demotes any other admins** — enforcing a single administrator.

If you omit `ADMIN_PASSWORD`, an invite email is sent; open the link to set a password.

> Supabase **Auth settings**: keep *"Enable email signups"* **off** (patients are invited, never self-registered). Add `NEXT_PUBLIC_SITE_URL` and `.../auth/callback` to the allowed redirect URLs.

### 6. (Optional) Seed demo data

Fill every screen with realistic sample data — patients, appointments, sessions,
progress charts, a published exercise plan, reminders — plus **one demo patient
login you can sign in with immediately** (no invite email needed):

```bash
node scripts/seed-demo.mjs
```

It prints a patient login (default `aarav.demo@physioflow.test` / `Test1234!`).
All demo rows use the `@physioflow.test` email domain and are deleted + recreated
on each run, so it's safe to re-run. This is clearly-labelled **sample** data.

### 7. Run

```bash
npm run dev          # http://localhost:3000
```

Sign in as the admin → you land on `/admin`. Patients you invite land on `/portal`.

---

## How the core flows work

### Roles & security
- Role lives in a dedicated **`user_roles`** table (not on `profiles`), so a patient can never escalate their own role by editing their profile. No client write policy exists on `user_roles` at all.
- **Row Level Security** is enabled on every table. Admin sees everything; each patient can read only their own records and can never write clinical data.
- Patients update *only* permitted contact fields through a `SECURITY DEFINER` function (`patient_update_contact`) — they are not granted `UPDATE` on `patients`.
- Middleware (`src/middleware.ts`) refreshes the session and enforces area access: patients can't reach `/admin/*`, the admin can't reach `/portal/*`, unauthenticated users are sent to `/login`.
- Server Actions re-check authorization server-side (`assertAdmin` / `assertPatient`) — never trusting the client.
- The service-role client (`lib/supabase/admin.ts`) is `server-only` and used strictly for inviting patient logins.

### Patient accounts
Only the admin creates patients. From a patient's profile, **Invite to portal** emails a secure setup link; the patient sets their own password at `/setup-account` and the login is linked to their record.

### Treatment sessions
Append-only — each session is inserted with an auto-incremented `session_number`; **previous records are never overwritten**. Pain scores recorded on a session are also stored as progress data points.

### Appointments
A Postgres **exclusion constraint** prevents double-booking of overlapping *scheduled* appointments; the UI surfaces a friendly message.

### Exercise prescriptions
Khushboo assigns exercises from the library, personalises dosage, and publishes a plan (optionally notifying the patient). Plans render to a branded **PDF** (`/admin/plans/[id]/pdf`; patients get `/portal/plans/[id]/pdf`).

### Progress & reports
Charts are built **only from actually recorded measurements** — no fabricated clinical values. Treatment-summary PDFs are generated on demand at `/admin/patients/[id]/summary/pdf`.

### Notifications
In-app notifications for admin and patients, with read/unread state and a live unread badge. Email/WhatsApp/push are **not** claimed as delivered — the architecture is ready (notifications table + types) but external delivery requires configuring a provider first.

---

## Deployment (Vercel)

1. Push this repo to GitHub.
2. Import it into **Vercel**.
3. Add the same environment variables (from `.env.local`) in **Vercel → Project → Settings → Environment Variables**. Set `NEXT_PUBLIC_SITE_URL` to your production URL.
4. In **Supabase → Auth → URL configuration**, add your production URL and `<prod-url>/auth/callback` to the redirect allowlist.
5. Deploy. Run the migrations/seed against your production project and re-run `bootstrap-admin.mjs` with production env values if the admin doesn't exist yet.

---

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Next.js ESLint |
| `node scripts/bootstrap-admin.mjs` | Create/elevate the single admin |

---

## Testing checklist

Run these against a real Supabase project with a separate admin and patient login.

**Admin:** login · add/edit patient · invite patient login · schedule/complete/miss appointment (and confirm double-booking is blocked) · add treatment session (history preserved) · assign & publish exercises · download prescription PDF · add progress measurement · generate summary PDF · create reminder.

**Patient:** login via invite · view dashboard/exercises/appointments/progress/plan · mark exercise complete + send feedback · open shared report · read notifications.

**Security:** patient cannot open `/admin/*` · patient cannot read another patient's data (verify via the API/SQL) · patient cannot change their role or edit clinical notes · unauthenticated users are redirected from protected pages.

---

## Notes & honest limitations

- Live end-to-end functionality depends on your Supabase configuration and has not been verified here; the integration code and setup steps are complete.
- External notification delivery (email/WhatsApp/push) is architected but not wired to a provider.
- PDF report **generation and download** (prescriptions, treatment summaries) is implemented. Uploading arbitrary files to the private `patient-documents` / `reports` buckets and sharing them is supported at the **data + RLS + patient-download** level (`shared_reports`, `/portal/reports/[id]`); a dedicated admin file-upload UI is a follow-up.
- `src/lib/supabase/database.types.ts` is hand-maintained; regenerate the authoritative version with `npm run db:types` once the Supabase CLI is linked.
