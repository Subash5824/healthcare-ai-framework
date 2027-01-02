import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import PatientLayout from '../components/PatientLayout';
import { formatDateTime, getErrorMessage } from '../utils/booking';

const EVENT_META = {
  appointment_booked: { label: 'Appointment Booked', variant: 'blue', dot: 'dot-blue', group: 'appointments' },
  appointment_rescheduled: { label: 'Appointment Rescheduled', variant: 'amber', dot: 'dot-blue', group: 'appointments' },
  appointment_cancelled: { label: 'Appointment Cancelled', variant: 'red', dot: 'dot-red', group: 'appointments' },
  symptom_submitted: { label: 'Symptom Submitted', variant: 'teal', dot: 'dot-teal', group: 'symptoms' },
  agent_recommendation: { label: 'AI Agent Recommendation', variant: 'teal', dot: 'dot-teal', group: 'symptoms' },
  urgent_alert: { label: 'Urgent Alert Raised', variant: 'red', dot: 'dot-red', group: 'alerts' },
  urgent_request_sent_to_admin: { label: 'Urgent Request Sent', variant: 'amber', dot: 'dot-red', group: 'alerts' },
  urgent_doctor_assigned: { label: 'Doctor Assigned (Urgent)', variant: 'green', dot: 'dot-green', group: 'alerts' },
  urgent_marked_non_urgent: { label: 'Marked Non-Urgent', variant: 'neutral', dot: 'dot-teal', group: 'alerts' },
  consultation_completed: { label: 'Consultation Completed', variant: 'green', dot: 'dot-green', group: 'consultations' },
};

export default function PatientTimeline() {
  const [events, setEvents] = useState([]);
  const [trendSummary, setTrendSummary] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [filter, setFilter] = useState('all'); // all | appointments | consultations | alerts
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [newSlot, setNewSlot] = useState('');

  const loadTimeline = async () => {
    setLoading(true);
    setError('');
    try {
      const [tlRes, apptRes, docRes] = await Promise.all([
        api.get('/patient/timeline'),
        api.get('/appointment/mine'),
        api.get('/patient/doctors'),
      ]);
      setEvents(tlRes.data?.events || []);
      setTrendSummary(tlRes.data?.trend_summary || []);
      setAppointments(apptRes.data?.appointments || []);
      setDoctors(docRes.data?.doctors || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load health timeline'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTimeline();
  }, []);

  const apptMap = useMemo(() => {
    const map = new Map();
    for (const a of appointments) map.set(a.id, a);
    return map;
  }, [appointments]);

  const docMap = useMemo(() => {
    const map = new Map();
    for (const d of doctors) map.set(d.id, d);
    return map;
  }, [doctors]);

  const upcomingCount = useMemo(
    () =>
      appointments.filter(
        (a) =>
          (a.status === 'booked' || a.status === 'rescheduled') &&
          new Date(a.slot_time).getTime() >= Date.now()
      ).length,
    [appointments]
  );

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return events;
    return events.filter((ev) => {
      const meta = EVENT_META[ev.event_type];
      return meta?.group === filter;
    });
  }, [events, filter]);

  const handleCancel = async (appointmentId) => {
    setBusyId(appointmentId);
    setError('');
    try {
      await api.put(`/appointment/${appointmentId}/cancel`);
      await loadTimeline();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to cancel appointment'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget || !newSlot) return;
    setBusyId(rescheduleTarget);
    setError('');
    try {
      await api.put(`/appointment/${rescheduleTarget}/reschedule`, {
        slot_time: new Date(newSlot).toISOString(),
      });
      setRescheduleTarget(null);
      setNewSlot('');
      await loadTimeline();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to reschedule appointment'));
    } finally {
      setBusyId(null);
    }
  };

  const describeEvent = (ev) => {
    const d = ev.event_data || {};
    if (ev.event_type === 'appointment_booked' || ev.event_type === 'appointment_rescheduled') {
      const doc = docMap.get(d.doctor_id);
      const title = doc
        ? `${doc.users?.full_name || 'Doctor'} (${doc.specialization})`
        : 'Appointment';
      const slot = d.slot_time || d.new_slot_time;
      return {
        title,
        detail: slot ? `Scheduled for ${formatDateTime(slot)}` : 'Appointment updated',
      };
    }
    if (ev.event_type === 'appointment_cancelled') {
      return {
        title: 'Appointment Cancelled',
        detail: d.slot_time ? `Slot: ${formatDateTime(d.slot_time)}` : 'Cancelled by patient',
      };
    }
    if (ev.event_type === 'symptom_submitted' || ev.event_type === 'agent_recommendation') {
      const conf = d.confidence != null ? ` (${Math.round(d.confidence * 100)}% confidence)` : '';
      return {
        title: `Matched: ${d.specialty || 'General Medicine'}${conf}`,
        detail: `Routing: ${d.routing || d.decision || 'evaluated'}`,
      };
    }
    if (ev.event_type === 'urgent_alert' || ev.event_type === 'urgent_request_sent_to_admin') {
      return {
        title: `Urgent Request: ${d.matched_pattern || 'Alert'}`,
        detail:
          ev.event_type === 'urgent_request_sent_to_admin'
            ? `Sent to Admin review (${d.verification_score ?? '?'}/3) • Callback: ${d.callback_phone || 'N/A'}`
            : 'Emergency screening triggered • Hospital staff notified',
      };
    }
    if (ev.event_type === 'urgent_doctor_assigned') {
      return {
        title: `Assigned Doctor: ${d.doctor_name || 'On-Call Doctor'} (${d.specialization || 'Specialist'})`,
        detail: 'Admin verified urgent request and notified doctor',
      };
    }
    if (ev.event_type === 'urgent_marked_non_urgent') {
      return {
        title: `Marked Non-Urgent: ${d.matched_pattern || 'Triage Request'}`,
        detail: 'Admin reviewed and closed urgent flag; regular booking advised',
      };
    }
    if (ev.event_type === 'consultation_completed') {
      return {
        title: 'Doctor Consultation Completed',
        detail: d.notes || 'Consultation notes and prescription recorded',
      };
    }
    return {
      title: ev.event_type.replace(/_/g, ' '),
      detail: JSON.stringify(d),
    };
  };

  return (
    <PatientLayout
      title="Health Timeline"
      subtitle="Your chronological care history and symptom trends"
    >
      {error && <div className="error-inline">{error}</div>}

      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 14.5, color: '#132238' }}>Trend Summary</strong>
          {trendSummary.map((t) => (
            <Badge key={t.specialty} variant="amber">
              Recurring: {t.specialty} ×{t.count} (Last 30 days)
            </Badge>
          ))}
          <Badge variant="blue">{upcomingCount} Upcoming Visit</Badge>
          <Badge variant="neutral">{events.length} Total Events</Badge>
        </div>
      </div>

      <div className="filter-tabs" role="tablist">
        {[
          { id: 'all', label: 'All' },
          { id: 'appointments', label: 'Appointments' },
          { id: 'consultations', label: 'Consultations' },
          { id: 'alerts', label: 'Alerts' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`filter-tab ${filter === t.id ? 'is-active' : ''}`}
            onClick={() => setFilter(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card">Loading timeline...</div>
      ) : filteredEvents.length === 0 ? (
        <div className="card">No timeline events found for this filter.</div>
      ) : (
        <div className="timeline-list">
          {filteredEvents.map((ev) => {
            const meta = EVENT_META[ev.event_type] || {
              label: ev.event_type,
              variant: 'neutral',
              dot: 'dot-teal',
            };
            const summary = describeEvent(ev);
            const apptId = ev.event_data?.appointment_id;
            const linkedAppt = apptId ? apptMap.get(apptId) : null;
            const canModifyAppt =
              ev.event_type === 'appointment_booked' &&
              linkedAppt &&
              (linkedAppt.status === 'booked' || linkedAppt.status === 'rescheduled');

            return (
              <div key={ev.id} className="timeline-item">
                <span className={`timeline-dot ${meta.dot}`} />
                <div
                  className="card"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 16,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', gap: 22, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 160 }}>
                      <div style={{ fontSize: 12.5, color: '#64748b', marginBottom: 6 }}>
                        {formatDateTime(ev.created_at)}
                      </div>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{summary.title}</div>
                      <div style={{ fontSize: 13.5, color: '#475569', marginTop: 4 }}>
                        {summary.detail}
                      </div>
                    </div>
                  </div>

                  {canModifyAppt && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyId === linkedAppt.id}
                        onClick={() => {
                          setRescheduleTarget(linkedAppt.id);
                          setNewSlot('');
                        }}
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        disabled={busyId === linkedAppt.id}
                        onClick={() => handleCancel(linkedAppt.id)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(rescheduleTarget)}
        title="Reschedule Appointment"
        onClose={() => setRescheduleTarget(null)}
      >
        <form onSubmit={handleReschedule}>
          <div className="form-group">
            <label className="form-label">New Date & Time</label>
            <input
              type="datetime-local"
              className="input"
              value={newSlot}
              onChange={(e) => setNewSlot(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={busyId === rescheduleTarget}>
            {busyId === rescheduleTarget ? 'Updating...' : 'Confirm Reschedule'}
          </button>
        </form>
      </Modal>
    </PatientLayout>
  );
}
