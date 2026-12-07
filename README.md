# PlanMate

PlanMate is a structured activity planning and people-matching platform (Luma / Meetup / Unstop model). It follows an intentional core loop—**Intent → People → Plan → Activity → Feedback**—with Activity-first discovery by default, optional People-first discovery, and strict state separation between join requests, accepted participants, and paid bookings.

## Tech Stack

- **Frontend:** React 19, TypeScript (strict), Vite, React Router
- **Styling & Motion:** Tailwind CSS v4, Lucide Icons, Framer Motion
- **Backend & Auth:** Supabase (PostgreSQL, Row Level Security, Auth, `SECURITY DEFINER` atomic capacity RPCs)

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
   Copy `.env.example` to `.env` and fill in your Supabase project credentials:
   ```bash
   cp .env.example .env
   ```
   Required variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

   > Note: If `.env` is not configured, the app gracefully runs in Local Preview Mode without crashing.

4. **Apply the database schema**
   Run `supabase/migrations/001_initial_schema.sql` in your Supabase SQL Editor (or via Supabase CLI) to create all tables, triggers, Row Level Security policies, and atomic capacity RPCs (`request_to_join_plan`, `decide_join_request`).

5. **Run the development server**
   ```bash
   npm run dev
   ```
