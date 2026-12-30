export function formatDateTime(iso) {
  if (!iso) return 'Not scheduled';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatSlotShort(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  const timeStr = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) {
    return `Today, ${timeStr}`;
  }
  if (d.toDateString() === tomorrow.toDateString()) {
    return `Tomorrow, ${timeStr}`;
  }
  return d.toLocaleString(undefined, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isToday(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return d.toDateString() === new Date().toDateString();
}

export function getTokenCode(id) {
  if (!id) return '--------';
  return String(id).slice(0, 8).toUpperCase();
}

export function downloadBookingIcs({ appointment, doctorName, specialization, patientName }) {
  if (!appointment?.slot_time) return;
  const start = new Date(appointment.slot_time);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const toIcsDate = (dt) =>
    dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SymptoCare AI//Patient Portal//EN',
    'BEGIN:VEVENT',
    `UID:${appointment.id}@symptocare.ai`,
    `DTSTAMP:${toIcsDate(new Date())}`,
    `DTSTART:${toIcsDate(start)}`,
    `DTEND:${toIcsDate(end)}`,
    `SUMMARY:Appointment with ${doctorName || 'Doctor'} (${specialization || 'Consultation'})`,
    `DESCRIPTION:Patient: ${patientName || 'Patient'} | Token: ${getTokenCode(appointment.id)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `appointment-${getTokenCode(appointment.id)}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildWhatsAppShareUrl({ appointment, doctorName, specialization, patientName }) {
  const text =
    `SymptoCare AI Appointment Confirmation\n` +
    `Token: ${getTokenCode(appointment?.id)}\n` +
    `Patient: ${patientName || 'Patient'}\n` +
    `Doctor: ${doctorName || 'Doctor'} (${specialization || 'Specialist'})\n` +
    `Slot: ${formatDateTime(appointment?.slot_time)}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function speakText(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

export function getErrorMessage(err, fallback = 'Something went wrong') {
  return err?.response?.data?.error || err?.response?.data?.detail || err?.message || fallback;
}
