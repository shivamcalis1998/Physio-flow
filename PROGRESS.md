# PhysioFlow — Build Progress Checklist

A production physiotherapy management platform for Khushboo (admin) and her patients.
Stack: Next.js 14 (App Router) · TypeScript · Tailwind · shadcn/ui · Supabase (Postgres/Auth/Storage) · Recharts · React Hook Form + Zod · @react-pdf/renderer.

> Legend: `[x]` done · `[~]` in progress · `[ ]` todo
> Kept honest: an item is `[x]` only when the code for it actually exists.

## Phase 0 — Foundation
- [x] Toolchain check (Node 22, npm 10, git)
- [x] package.json + dependency set (installed, 421 pkgs)
- [x] TypeScript / Next / Tailwind / PostCSS config
- [x] Design system (cream + sage palette, light/dark tokens, globals.css)
- [x] shadcn-style UI primitives (button, card, dialog, select, table, …)
- [x] .env.example + .gitignore + README

## Phase 1 — Database & Backend
- [x] SQL migration: enums + core tables (0001_init.sql)
- [x] SQL migration: RLS policies + patient self-service RPC (0002_rls.sql)
- [x] SQL migration: helper functions, triggers, indexes, overlap guard
- [x] SQL migration: storage buckets + policies (0003_storage.sql)
- [x] Seed: exercise categories + starter library (seed.sql)
- [x] Admin bootstrap script (single admin, demotes others)
- [x] TypeScript DB types (hand-maintained)
- [x] Supabase client utilities (browser, server, admin, middleware)

## Phase 2 — Auth & Roles
- [x] Middleware route protection + role redirect
- [x] Login page (role-based redirect)
- [x] Patient invite → set-password flow + auth callback route
- [x] Forgot-password flow
- [x] Server-side auth guards (requireAdmin / requirePatient / assert*)

## Phase 3 — Admin app
- [x] App shell: sidebar + topbar (responsive) + theme toggle + global search + bell
- [x] Dashboard (live KPIs, today's timeline, follow-ups, recent)
- [x] Patient management (list, filters, add/edit, archive, invite)
- [x] Patient profile (tabs: overview/sessions/appointments/exercises/progress)
- [x] Appointments (day/week/month calendar, CRUD, status, conflict guard)
- [x] Daily planner (per-day patient cards, prev session summary, add session)
- [x] Treatment sessions (append-only, auto session number)
- [x] Exercise library (grid, search, category filter, CRUD)
- [x] Exercise assignment + PDF prescription
- [x] Progress tracking (Recharts, add measurement)
- [x] Reminders / notifications center
- [x] Reports module (treatment summary PDF)
- [x] Settings (practice profile, defaults, password)

## Phase 4 — Patient portal
- [x] Patient shell + dashboard
- [x] My exercises (mark complete, feedback)
- [x] My appointments (upcoming + past)
- [x] My progress (charts, shared reports)
- [x] My treatment plan (+ prescription PDF)
- [x] Notifications (mark read / all read)
- [x] No-record fallback page

## Phase 5 — Hardening & delivery
- [x] Global search + filters
- [x] Loading / empty / error states, confirm dialogs, toasts
- [x] TypeScript typecheck passes (tsc --noEmit, 0 errors)
- [~] Production build (`npm run build`) — running/verify
- [~] Security pass (RLS designed + reasoned; needs live verification)
- [ ] End-to-end manual test with a real Supabase project
- [x] README: setup, Supabase, Vercel deploy

## Known follow-ups (need live credentials to verify)
- Provision Supabase project, run migrations 0001–0003 + seed, set env vars.
- Bootstrap the single admin (Khushboo) via scripts/bootstrap-admin.mjs.
- Verify RLS with separate admin + patient logins (see README testing checklist).
- Wire an external provider before claiming email/WhatsApp/push delivery.
