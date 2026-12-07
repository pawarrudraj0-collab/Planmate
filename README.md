# PlanMate — Structured Real-World Activity Planning Platform

**PlanMate** is a full-stack, editorial activity-planning and social coordination platform built for discovering, hosting, and joining curated real-world plans across Indian cities. Designed around a structured **Plan** primitive rather than open-ended chat feeds, PlanMate pairs high-craft editorial typography with database-authoritative seat locking, host approval controls, real-time discussion threads, and transparent Indian Rupee (`₹`) ticketing.

**Live Production App:** [https://planmate-five.vercel.app](https://planmate-five.vercel.app)

---

## Core Features

### 1. Editorial Design System & Dual Themes
* **Botanical Emerald & Raw Alabaster Palette:** Crafted with warm editorial paper tones (`#F7F5F0`), deep botanical emerald accents (`#153E35`), fired terracotta highlights (`#C85A32`), and crisp `1px` hairline borders—built to feel like a modern print-and-digital publication rather than a generic SaaS dashboard.
* **Warm Espresso Dark Mode:** Full support for both Light Mode (default) and Warm Espresso Dark Mode (`#181614` / `#8FC4B4`) with zero contrast or overflow regressions across desktop (`1440×900`) and mobile (`390×844`).

### 2. Unified Discovery & Structured Plan Creation
* **Activity-First & People-First Discovery (`/discover`):** Browse plans across 5 core categories (**Sports & Fitness**, **Tech & Learning**, **Entertainment**, **Outdoor Activities**, **Social & Creative**) filtered by city/locality (Vasai-Virar, Bandra, Powai, Andheri, etc.), date window, and pricing—or toggle to **People & Hosts** to discover verified organizers by shared interests.
* **Live INR Ticket & Fee Calculator (`/plans/new`):** Create free or paid plans with configurable capacity (`2–100`), optional host approval gates, risk acknowledgement waivers, and a sticky real-time breakdown showing `Host Ticket Price + PlanMate Platform Fee (10%, min ₹15) = Total Participant Price`.

### 3. Concurrency-Safe Seat Locking & Paid Hold Expiration
* **Row-Locked FIFO Serialization (`FOR UPDATE`):** Both `request_to_join_plan` and `decide_join_request` run as `SECURITY DEFINER` Postgres RPCs that acquire an exclusive row lock on the `plans` record. Even if two users click **Join** on the final remaining seat at the exact same millisecond (for either free instant-join or paid plans), requests execute strictly one-by-one—making overbooking mathematically impossible.
* **15-Minute Paid Seat Holds:** When a participant enters `approved_pending_payment`, their seat is reserved for 15 minutes (`payment_hold_expires_at`). Abandoned checkouts are automatically released by `release_expired_seat_holds()`, re-opening `full` plans back to `open`.
* **Live Seat Reconciliation:** Subscribes to Supabase Realtime `postgres_changes` on both `plans` and `plan_participants` so concurrent viewers immediately see `OPEN → FULL` transitions without refreshing.

### 4. Luma-Style Plan Discussion, Host Announcements & Smart Notifications
* **Gated Event Discussion Thread:** Automatically unlocked on `/plans/:id` for the host and `confirmed` participants, featuring pinned **Host Announcements** and deduplicated real-time messaging.
* **Real-Time In-App Notification Bell:** Instant alerts for join requests, approvals/declines, payment confirmations, live chat messages (via Postgres trigger), and automatic 24-hour `starting_soon` event reminders.

### 5. Post-Activity Recognition, Safety Controls & Admin Moderation
* **Activity Completion & Peer Feedback:** Hosts mark events `completed` via `complete_plan()`, incrementing verified `attended_count` records and unlocking positive recognition tags (`Punctual`, `Great Host`, `Well Organized`, `High Energy`, `Friendly`).
* **Trust, Safety & Admin Queue (`/admin`):** Built-in user/plan reporting, user blocking (enforced via RLS and client filtering), and a role-protected `/admin` moderation queue with live transaction logs.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons |
| **Backend & Database** | Supabase (PostgreSQL, Row-Level Security, `SECURITY DEFINER` RPCs, Realtime, Auth) |
| **Payments** | Razorpay Standard Checkout (Edge Functions) + Built-in Test Mode Payment Simulator |
| **Deployment & Edge** | Vercel (SPA routing + security headers), Supabase Edge Functions (Deno) |

---

## Project Architecture

```text
planmate/
├── public/
│   ├── favicon.svg                  # Custom geometric PlanMate monogram
│   └── og-preview.png               # 1200x630 Open Graph / WhatsApp link preview card
├── src/
│   ├── components/
│   │   ├── FeedbackModal.tsx        # Post-activity peer recognition tags & notes
│   │   ├── Footer.tsx               # Dynamic environment-aware editorial footer
│   │   ├── Navbar.tsx               # Responsive header, theme toggle, bell & admin link
│   │   ├── NotificationBell.tsx     # Realtime notification drawer + 24h reminder sync
│   │   ├── PaymentCheckoutModal.tsx # Itemized INR checkout + Test Mode Simulator
│   │   ├── PlanCard.tsx             # Editorial plan card with live spot counters
│   │   ├── PlanDiscussion.tsx       # Realtime Luma-style chat & host announcements
│   │   └── ReportModal.tsx          # Safety reporting & user blocking modal
│   ├── context/
│   │   ├── AuthContext.tsx          # Email/Password + Google OAuth + profile resilience
│   │   └── ThemeContext.tsx         # Light & Warm Espresso Dark Mode state
│   ├── lib/
│   │   ├── sanitizeUrl.ts           # Strict http/https protocol allowlist helper
│   │   └── supabase.ts              # Supabase client & Local Preview Mode detection
│   ├── pages/
│   │   ├── LandingPage.tsx          # Editorial hero, workflow & curated preview
│   │   ├── AuthPage.tsx             # Sign in, Sign up & Google OAuth flow
│   │   ├── OnboardingPage.tsx       # 3-step profile, interest & city/area setup
│   │   ├── DiscoverPage.tsx         # Activity-first & People-first discovery
│   │   ├── CreatePlanPage.tsx       # Plan builder with live INR fee calculator
│   │   ├── PlanDetailPage.tsx       # Luma-style detail view, host inbox & seat state
│   │   ├── DashboardPage.tsx        # Hosted, attending, pending inbox & past plans
│   │   └── AdminPage.tsx            # Role-guarded moderation queue & transaction logs
│   └── services/                    # Typed Supabase RPC, realtime & fallback services
├── supabase/
│   ├── functions/
│   │   ├── create-razorpay-order/   # Server-authoritative INR order creation
│   │   └── verify-razorpay-payment/ # HMAC-SHA256 signature & hold verification
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   ├── 002_phase5_completion_safety.sql
│   │   ├── 003_notifications_and_security.sql
│   │   ├── 004_atomic_last_seat_and_holds.sql
│   │   └── 005_grants_and_profile_policies.sql
│   └── seed.sql                     # Sample plans across Mumbai localities
└── vercel.json                      # Security headers & SPA fallback rewrites
