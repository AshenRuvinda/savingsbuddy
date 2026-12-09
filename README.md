# SavingsBuddy

A production-ready personal finance and task budget management web application built with **Next.js (App Router, JavaScript)**, **Tailwind CSS**, **Recharts**, and **Supabase** (PostgreSQL, Auth, Storage, and Row Level Security).

## Features

- **Authentication**: Email/password registration, login, logout, forgot password, password reset, and SSR session persistence.
- **My Profile**: Personal details, private profile picture upload/replace/remove in Supabase Storage (`avatars` bucket), and email update verification.
- **Financial Preferences**: Default currency (`LKR` default + `USD`, `EUR`, `GBP`, `INR`, `AUD`), expected monthly salary, payment day, monthly savings target, date format, and light/dark/system theme.
- **Salary & Income**: Expected salary configuration, one-click monthly salary confirmation, and additional income tracking.
- **Daily Expenses**: Quick expense entry, custom categories, daily/weekly/monthly filters, search, optional task linking, and category spending charts.
- **Tasks & Budget Allocation**: Task management with Kanban To-Do board, allocated budgets, automatic actual spending calculation, 75%/90%/100%+ budget warnings, and automatic budget release on completion.
- **Savings Goals**: Goal creation, contribution tracking, progress bars, and comparison charts.
- **Dashboard & Reports**: Real-time financial calculations, historical month/year selector, Recharts analytics, and CSV report export.

## Environment Variables

Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-publishable-key
```

> Never expose `SUPABASE_SERVICE_ROLE_KEY` or database passwords in client code.

## Database Setup (Supabase)

1. Create a new project in [Supabase](https://supabase.com).
2. Open the **SQL Editor** and run the migration in `supabase/migrations/20261209000001_initial_schema.sql`.
3. In **Authentication -> URL Configuration**, add your local and production redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://your-vercel-domain.vercel.app/auth/callback`

## Local Development

```bash
npm install
npm run dev
```

## Deployment to Vercel

1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com).
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel Project Settings -> Environment Variables.
4. Deploy.
