-- Migration for Admin-first Urgent Verification flow on public.urgent_alerts
ALTER TABLE public.urgent_alerts
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'pending' CHECK (status IN ('pending', 'assigned', 'non_urgent', 'resolved')),
  ADD COLUMN IF NOT EXISTS callback_phone text,
  ADD COLUMN IF NOT EXISTS qa_answers jsonb,
  ADD COLUMN IF NOT EXISTS assigned_doctor_id uuid REFERENCES public.doctors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_at timestamptz;
