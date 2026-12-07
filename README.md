# PlanMate

PlanMate is a structured activity planning and people-matching platform (Luma / Meetup / Unstop model). It follows an intentional core loop—**Intent → People → Plan → Activity → Feedback**—with Activity-first discovery by default, optional People-first discovery, and strict state separation between join requests, accepted participants, and paid bookings.

## Tech Stack

- **Frontend:** React 19, TypeScript (strict), Vite, React Router
- **Styling & Motion:** Tailwind CSS v4, Lucide Icons, Framer Motion
- **Backend, Auth & Realtime:** Supabase (PostgreSQL, Row Level Security, Auth, Realtime, `SECURITY DEFINER` atomic RPCs, Edge Functions)
- **Payments:** Razorpay Test Mode Checkout with server-authoritative order creation and HMAC-SHA256 verification

## Approved Categories

- `Sports & Fitness`
- `Tech & Learning`
- `Entertainment`
- `Outdoor Activities`
- `Social & Creative`

## Local Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/pawarrudraj0-collab/Planmate.git
   cd Planmate
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your public client keys:
   ```bash
   cp .env.example .env
   ```
   Required frontend variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_RAZORPAY_KEY_ID` (public Test Key ID only — never put `RAZORPAY_KEY_SECRET` or `SUPABASE_SERVICE_ROLE_KEY` in frontend `.env`)

   > Note: If `.env` is not configured, PlanMate runs cleanly in Local Preview Mode with sample plans, profiles, test payment simulation, and local discussion/moderation previews.

4. **Apply database migrations & seed data**
   Run the following SQL files in order inside your Supabase SQL Editor (or via Supabase CLI):
   1. `supabase/migrations/001_initial_schema.sql` — tables, triggers, RLS policies, `request_to_join_plan`, and `decide_join_request`
   2. `supabase/migrations/002_phase5_completion_safety.sql` — `complete_plan` RPC and admin moderation policies
   3. `supabase/seed.sql` — sample plans across all 5 approved categories and Mumbai areas (run after at least one user signs up)

5. **Deploy Supabase Edge Functions (Razorpay Test Mode)**
   Set your server secrets in Supabase (`supabase secrets set`):
   - `RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET`
   - `RAZORPAY_WEBHOOK_SECRET` (optional, defaults to `RAZORPAY_KEY_SECRET`)

   Then deploy the Edge Functions:
   ```bash
   supabase functions deploy create-razorpay-order
   supabase functions deploy verify-razorpay-payment
   ```

6. **Run the development server**
   ```bash
   npm run dev
   ```
