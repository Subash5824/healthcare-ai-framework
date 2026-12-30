# Healthcare AI Framework — Backend API

Node.js + Express REST API server bridging the React frontend, Supabase PostgreSQL/Auth, the FastAPI AI service, and email/SMS notifications.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env` from `.env.example` and configure required environment variables:
   - `SUPABASE_URL` — Supabase project URL
   - `SUPABASE_ANON_KEY` — Supabase publishable/anon key
   - `SUPABASE_SERVICE_ROLE_KEY` — Supabase secret/service-role key
   - `AI_SERVICE_URL` — FastAPI AI service base URL (default: `http://localhost:8000`)
   - `PORT` — API port (default: `5000`)
   - `EMAIL_USER`, `EMAIL_PASS` — Gmail SMTP credentials (optional; emails are `skipped` if omitted)
   - `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM` — Twilio SMS credentials (optional; SMS is `skipped` if omitted)

## Start Server

```bash
node server.js
```

For development with auto-reload:

```bash
npm run dev
```

## API Route Groups

- **Health**:
  - `GET /health`
- **Auth** (`/api/auth`):
  - `POST /api/auth/register`
  - `POST /api/auth/login` (triggers 24-hour appointment reminders for patients)
  - `POST /api/auth/send-otp`, `POST /api/auth/verify-otp`
- **Patient** (`/api/patient`, auth required):
  - `GET /api/patient/profile`, `PUT /api/patient/profile`
  - `POST /api/patient/symptoms` (includes `negated_matches` and 30-day recurring symptom `trend`)
  - `POST /api/patient/guest-symptoms` (public guest triage without persistence)
  - `GET /api/patient/doctors`
  - `GET /api/patient/timeline` (returns `{ events, trend_summary }`)
  - `GET /api/patient/prescriptions`
  - `GET /api/patient/family`
- **Appointments** (`/api/appointment`, auth required):
  - `POST /api/appointment/book`
  - `PUT /api/appointment/:id/reschedule`
  - `PUT /api/appointment/:id/cancel`
  - `GET /api/appointment/mine`
- **Doctor** (`/api/doctor`, auth required):
  - `GET /api/doctor/profile`, `PUT /api/doctor/profile`
  - `PUT /api/doctor/availability`
  - `POST /api/doctor/consultation`
  - `GET /api/doctor/alerts`
  - `GET /api/doctor/patients`, `GET /api/doctor/stats`
  - `GET /api/doctor/patient/:id`
- **Admin** (`/api/admin`, admin role required):
  - `GET /api/admin/doctors`, `POST /api/admin/doctors`, `PUT /api/admin/doctors/:id`
  - `GET /api/admin/appointments`
  - `GET /api/admin/alerts`, `POST /api/admin/alerts/:id/acknowledge`
  - `GET /api/admin/rules`, `POST /api/admin/rules`, `PUT /api/admin/rules/:id`, `DELETE /api/admin/rules/:id`
  - `POST /api/admin/test-rule`
  - `GET /api/admin/reports`
  - `GET /api/admin/notifications`
  - `POST /api/admin/notify-urgent`
  - `GET /api/admin/system-status`
- **Agent** (`/api/agent`, auth required):
  - `POST /api/agent/chat`
