# SymptoCare AI — Patient Portal Frontend

React + Vite single-page web application for the **AI-Enabled Intelligent Patient Care and Healthcare Management Framework**.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` from `.env.example`:
   - `VITE_API_URL=http://127.0.0.1:5000/api`

## Development Server

```bash
npm run dev
```

Opens at `http://localhost:5173` (or `http://127.0.0.1:5173`).

## Patient Routes

- `/` — Sign In (`Regular Patient`), Create Account via Email OTP (`New Patient`), and Guest Symptom Check
- `/patient/overview` — Profile & Overview dashboard
- `/patient/symptoms` — Quick-Tap & Free-Text Symptom Checker with voice input, negation check, and recurring trend alerts
- `/patient/doctors` — Doctor matching, slot booking, and printable/shareable `.ics` Booking Slip
- `/patient/appointments` — Appointment management (Reschedule, Cancel, Print Ticket, WhatsApp Share)
- `/patient/timeline` — Chronological Health Timeline & 30-day symptom trend summary
- `/patient/assistant` — Deterministic AI Coordinator Agent chat with 4-step decision trace

> *Disclaimer: This system provides symptom-based guidance and urgent alerts only. It is not a medical diagnosis system.*
