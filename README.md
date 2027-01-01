# JosTEL — Joseph’s Technology Enhanced Learning

JosTEL is a role-based service booking, attendance, task workflow, and payroll hours platform built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, and **Supabase (PostgreSQL, Auth, Realtime)**.

## 1. Environment Setup

1. Create a Supabase project (PostgreSQL + Auth + Realtime).
2. Copy `.env.example` to `.env.local` and fill in your Supabase credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   ```
3. Install dependencies:
   ```bash
   npm install
   ```

## 2. Database Schema, RLS & Seed Data

1. Open your Supabase **SQL Editor** and run the migration file:
   - `supabase/migrations/0001_initial_schema.sql`
   This creates:
   - `profiles`, `attendance_logs`, `absence_requests`, `service_requests`, `payroll_records`, `notifications`
   - Case-insensitive unique username index (`profiles_username_lower_uidx`)
   - Exclusion constraint (`no_overlapping_accepted_tasks`) preventing overlapping accepted tasks for a Squaddie
   - Atomic RPCs (`accept_service_request`, `confirm_service_completion`)
   - Row Level Security (RLS) policies on every table
   - Realtime publication for live updates
2. Run the idempotent seed script:
   ```bash
   npm run seed
   ```
   This seeds the 4 core test accounts, additional Squaddies (`Deva`, `Arun`, `Guru`, `Guna`, `Tiru`, `Leo`, `Mike`, `Akash`) and Faculty (`Prof. Mary`, `Dr. Aris`, `Prof. Sarah`, `Dr. Charles`, `Prof. Ram`, `Dr. Kavitha`), attendance rows, absence requests, service requests in every status, and payroll records.

### Seeded Test Credentials

| Role | Username | Password |
| :--- | :--- | :--- |
| Squaddie | `Dn` | `dn@12` |
| Faculty | `George` | `g2r2@123` |
| Co-Ordinator | `George Roy` | `g2r2@1234` |
| Admin | `Dharsan` | `dn@1221` |

## 3. Attendance Rules (Testing Phase vs Production)

During the testing phase, check-in and check-out work at **any time** and record real timestamps.

All shift and late-arrival rules (IST / `Asia/Kolkata`):
- **Shift 1**: 10:00 AM – 1:00 PM
- **Shift 2**: 2:00 PM – 5:00 PM
- Late after 10:00 AM (Shift 1) or 2:00 PM (Shift 2)
- Blocked before 10:00 AM, between 1:00 PM – 2:00 PM, and after 5:00 PM

These rules are written and commented out in one file: **`src/lib/attendance-rules.ts`**.
To enable them for production:
1. Open `src/lib/attendance-rules.ts`.
2. Uncomment the `PRODUCTION SHIFT & LATE-ARRIVAL LOGIC` block inside `evaluateCheckInIST`.
3. Remove the testing-phase `return { allowed: true, status: 'Present', shift: 'Open (Testing)' };` block at the bottom of the function.

## 4. Running Locally

```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) — you will be redirected to `/login`.

## 5. End-to-End Walkthrough (All 4 Roles)

1. **Squaddie (`Dn` / `dn@12`)**:
   - Before check-in, verify `My Assigned Tasks`, `Faculty Requests`, and `Notification Center` are disabled in the sidebar, and the `"Unable to work?"` absence form is visible.
   - Click **Check In Now** to record a real check-in timestamp and unlock all sections.
   - Open **Profile** to update username, password, department, or service skills (`Video Editing`, `Audio Editing`, `Simulation`, `Poster Making`).
2. **Faculty (`George` / `g2r2@123`)**:
   - Open **Booking System**: only currently checked-in Squaddies appear under their selected skills.
   - Book `Dn` for a service, date, time range, and description.
   - Check **My Requests** to track status and any rejection reasons.
3. **Squaddie (`Dn`)**:
   - Open **Faculty Requests**, click **View Request**, and **Accept Request** (or **Reject Request** with a mandatory reason).
   - Open **My Assigned Tasks**, click **Set In Progress**, then **Completed** (`Awaiting Confirmation`).
4. **Faculty (`George`)**:
   - Open **Notifications**, see `"Confirmation of Work Completion from Dn"`, and click **Confirm** (or **Not Completed** with a reason to return it to `In Progress`).
5. **Co-Ordinator (`George Roy` / `g2r2@1234`)**:
   - **Faculty Management**: create, edit, or deactivate Faculty accounts.
   - **Payroll**: view the live hours-worked table, per-Squaddie total hours, filter, and **Export CSV**.
   - **Absence Requests**: view and acknowledge reasons submitted by Squaddies.
6. **Admin (`Dharsan` / `dn@1221`)**:
   - **Dashboard**: view live logged-in user counts by category and recent requests/tasks, with **View All** to **Pending Activities** (Kanban board).
   - **Users Management**: create, edit, reset credentials, and deactivate Squaddie, Faculty, and Co-Ordinator accounts.
   - **Attendance**: view Present/Absent/Late summaries, late Squaddies list, search/filter, and **Export CSV**.
   - **Reports**: filter completed work by Faculty, Squaddie, and date range, view finalized count, and **Export CSV**.
