# PlanMate — Structured Real-World Activity Planning Platform

**PlanMate** is a full-stack, editorial activity-planning and social coordination platform built for discovering, hosting, and joining curated real-world plans across Indian cities. Designed around a structured **Plan** primitive rather than open-ended chat feeds, PlanMate pairs high-craft editorial typography with database-authoritative seat locking, host approval controls, QR boarding passes, real-time discussion threads, and transparent Indian Rupee (`₹`) ticketing.

**Live Production App:** [https://planmate-five.vercel.app](https://planmate-five.vercel.app)

---

## Core Features

### 1. Editorial Design System & 3-Theme Switcher
* **Editorial Light Mode (Default):** Warm alabaster canvas (`#F7F5F0`), deep botanical emerald primary actions (`#153E35`), fired terracotta accents (`#C85A32`), and crisp `1px` hairline borders.
* **Warm Espresso Dark Mode:** Rich espresso dark surfaces (`#181614` / `#221F1C`) with sage mint primary CTAs (`#8FC4B4`).
* **Opt-In Neo-Brutalism Mode:** High-contrast surfaces (`#FAF7EE` / `#FFE58F`), bold `2px` ink borders (`#111111`), and `4px` hard offset shadows with tactile press states.

### 2. Unified Discovery & Structured Plan Creation
* **Activity-First & People-First Discovery (`/discover`):** Browse plans across 5 core categories (**Sports & Fitness**, **Tech & Learning**, **Entertainment**, **Outdoor Activities**, **Social & Creative**) filtered by city/locality, date window, free/paid toggle, and age criteria—or toggle to **People & Hosts** to inspect rich member profiles.
* **GPS Location Detect & Live Maps Pin (`/onboarding`, `/plans/new`):** Detect city/locality via browser GPS + OpenStreetMap Nominatim reverse geocoding, search live venues with embedded Google Maps previews, set optional age criteria (`All Ages`, `16+`, `18+`, `21+`, `Custom Min–Max`), and preview transparent pricing (`Host Ticket Price + Convenience Fee (incl. all taxes)`).
* **Paid Events Instant Booking:** Paid plans automatically enforce instant checkout upon payment (no pending host approval queue).

### 3. Concurrency-Safe Seat Locking, Paid Holds & QR Boarding Passes
* **Row-Locked FIFO Serialization (`FOR UPDATE`):** `request_to_join_plan` and `decide_join_request` run as `SECURITY DEFINER` Postgres RPCs that acquire an exclusive lock on the `plans` row and enforce age restrictions (`min_age` / `max_age`), preventing overbooking mathematically.
* **15-Minute Paid Seat Holds:** Approved/initiated paid seats reserve capacity for 15 minutes (`payment_hold_expires_at`). Abandoned checkouts are automatically released by `release_expired_seat_holds()`, re-opening `full` plans back to `open`.
* **Luma / BookMyShow-Style QR Tickets:** Every confirmed participant receives an auto-generated `PM-XXXXXXXX` ticket code and a scannable QR boarding pass (`TicketModal`) with Print / Save PDF support on `/plans/:id` and `/dashboard`.

### 4. Realtime Discussion, In-App & Email Notifications
* **Gated Event Discussion Thread:** Unlocked on `/plans/:id` for the host and `confirmed` participants, featuring pinned **Host Announcements** and deduplicated Supabase Realtime messaging.
* **In-App Bell & Gmail Email Notifications:** Instant in-app alerts (including 24h `starting_soon` reminders) plus `send-plan-email` Edge Function (powered by Resend) sending formatted HTML emails on approval and confirmation.

### 5. Post-Activity Recognition, Safety Controls & Admin User Directory
* **Activity Completion, Peer Feedback & Privacy:** Hosts mark plans `completed` via `complete_plan()`, unlocking positive recognition tags (`Punctual`, `Great Host`, `Well Organized`, `High Energy`, `Friendly`). Includes animated Cookie Consent banner and Terms & Privacy modal.
* **Admin Console (`/admin`):** Role-protected (`role = 'admin'`) console powered by `get_admin_user_stats()` featuring **Users & Activity Directory** (searchable/sortable hosted, participated & pending counts), **Plans & Revenue Overview**, **Moderation Queue**, and **Transactions**.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript (strict), Vite, Tailwind CSS v4, React Router, Framer Motion, Lucide Icons, `qrcode.react` |
| **Backend & Database** | Supabase (PostgreSQL, Row-Level Security, `SECURITY DEFINER` RPCs, Realtime, Auth) |
| **Geocoding & Maps** | OpenStreetMap Nominatim (geocoding & venue search) + Google Maps embeds |
| **Payments & Email** | Razorpay Standard Checkout + Resend (`send-plan-email` Edge Function) |
| **Deployment & Edge** | Vercel (SPA routing + security headers), Supabase Edge Functions (Deno) |

---

## Local Setup

1. **Clone & Install**
   ```bash
   git clone https://github.com/pawarrudraj0-collab/Planmate.git
   cd Planmate
   npm install
   ```

2. **Configure Frontend Environment Variables**
   Copy `.env.example` to `.env` and fill in your public client keys:
   ```bash
   cp .env.example .env
   ```
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_RAZORPAY_KEY_ID` (public Test Key ID only)

3. **Apply SQL Migrations in Order (`supabase/migrations/`)**
   Run these in the Supabase SQL Editor (or via Supabase CLI) in exact numerical order:
   1. `001_initial_schema.sql` — core tables, triggers, RLS, `request_to_join_plan`, `decide_join_request`
   2. `002_phase5_completion_safety.sql` — `complete_plan` RPC & admin report update policies
   3. `003_notifications_and_security.sql` — `notify_new_plan_message()` trigger & reminder RLS
   4. `004_atomic_last_seat_and_holds.sql` — `FOR UPDATE` locking, instant-join & 15-min paid seat holds
   5. `005_grants_and_profile_policies.sql` — schema grants & profile policy alignment
   6. `006_v2_profiles_age_maps_tickets.sql` — rich profiles, strict username regex, age criteria, venue coords, `PM-XXXXXXXX` ticket codes & non-recursive RLS
   7. `007_admin_users_view.sql` — `get_admin_user_stats()` admin user directory RPC
   8. `008_event_schedule_and_auto_close.sql` — `registration_deadline`, `created_at` vs `starts_at` schedule checks, `close_expired_plans()` auto-close RPC, and upgraded join/decide RPCs
   9. `009_approval_notifications.sql` — dual in-app notifications (`join_request`, `request_pending`, `request_approved`) for host and applicant
   10. `010_profile_banners_prompts_storage.sql` — profile banners, icebreaker prompts, Twitter/Website socials & `profile-media` Storage bucket
   11. `011_split_payouts_and_razorpay_route.sql` — `host_payout_accounts` & `host_payouts` ledger separating 100% host ticket share from Convenience Fee (incl. all taxes)
   12. `012_user_blocks_flag_and_plan_edits.sql` — `user_blocks` table with RLS, `notify_plan_flagged()`, and `notify_plan_updated()` cross-user RPCs
   13. *(Optional)* `seed.sql` — sample Mumbai plans across all 5 categories (run after at least one user signs up)

4. **Deploy Supabase Edge Functions & Server Secrets**
   ```bash
   # Razorpay + Optional Razorpay Route Auto-Split
   supabase secrets set RAZORPAY_KEY_ID=... RAZORPAY_KEY_SECRET=... RAZORPAY_ROUTE_ENABLED=false PUBLIC_APP_URL=https://planmate-five.vercel.app

   # Multi-recipient transactional emails via Brevo (recommended) or Resend fallback
   supabase secrets set BREVO_API_KEY=... BREVO_SENDER_EMAIL=... BREVO_SENDER_NAME=PlanMate

   supabase functions deploy create-razorpay-order
   supabase functions deploy verify-razorpay-payment
   supabase functions deploy send-plan-email --no-verify-jwt
   ```

5. **Run Development Server**
   ```bash
   npm run dev
   ```
