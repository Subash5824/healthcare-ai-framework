import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import Badge from '../components/Badge';
import { DoctorIcon, PrintIcon } from '../components/Icons';
import Modal from '../components/Modal';
import PatientLayout from '../components/PatientLayout';
import {
  buildWhatsAppShareUrl,
  downloadBookingIcs,
  formatDateTime,
  getErrorMessage,
  getTokenCode,
  isToday,
} from '../utils/booking';

const STATUS_BADGE = {
  booked: 'blue',
  rescheduled: 'amber',
  completed: 'green',
  cancelled: 'red',
};

export default function PatientAppointments() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [filter, setFilter] = useState('all'); // all | upcoming | completed | cancelled
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Modals
  const [slipAppt, setSlipAppt] = useState(null);
  const [rescheduleAppt, setRescheduleAppt] = useState(null);
  const [newSlotTime, setNewSlotTime] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [apptRes, docRes] = await Promise.all([
        api.get('/appointment/mine'),
        api.get('/patient/doctors'),
      ]);
      setAppointments(apptRes.data?.appointments || []);
      setDoctors(docRes.data?.doctors || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load appointments'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const doctorMap = useMemo(() => {
    const map = new Map();
    for (const d of doctors) map.set(d.id, d);
    return map;
  }, [doctors]);

  const counts = useMemo(() => {
    const upcoming = appointments.filter(
      (a) => a.status === 'booked' || a.status === 'rescheduled'
    ).length;
    const completed = appointments.filter((a) => a.status === 'completed').length;
    const cancelled = appointments.filter((a) => a.status === 'cancelled').length;
    return { all: appointments.length, upcoming, completed, cancelled };
  }, [appointments]);

  const filtered = useMemo(() => {
    if (filter === 'upcoming') {
      return appointments.filter((a) => a.status === 'booked' || a.status === 'rescheduled');
    }
    if (filter === 'completed') {
      return appointments.filter((a) => a.status === 'completed');
    }
    if (filter === 'cancelled') {
      return appointments.filter((a) => a.status === 'cancelled');
    }
    return appointments;
  }, [appointments, filter]);

  const todayAppt = useMemo(
    () =>
      appointments.find(
        (a) => (a.status === 'booked' || a.status === 'rescheduled') && isToday(a.slot_time)
      ) || null,
    [appointments]
  );
  const todayDoc = todayAppt ? doctorMap.get(todayAppt.doctor_id) : null;

  const handleCancel = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await api.put(`/appointment/${id}/cancel`);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to cancel appointment'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleAppt || !newSlotTime) return;
    setBusyId(rescheduleAppt.id);
    setError('');
    try {
      await api.put(`/appointment/${rescheduleAppt.id}/reschedule`, {
        slot_time: new Date(newSlotTime).toISOString(),
      });
      setRescheduleAppt(null);
      setNewSlotTime('');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to reschedule appointment'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PatientLayout
      title="My Appointments"
      subtitle="Manage your upcoming and past consultations"
    >
      {error && <div className="error-inline">{error}</div>}

      {todayAppt && (
        <div className="banner-amber">
          <span>
            Upcoming Appointment Today • {formatDateTime(todayAppt.slot_time)} with{' '}
            {todayDoc?.users?.full_name || 'Doctor'} ({todayDoc?.specialization || 'Specialist'})
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {todayDoc?.contact && (
              <a href={`tel:${todayDoc.contact}`} className="btn btn-outline btn-sm">
                Call Desk
              </a>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setSlipAppt(todayAppt)}
            >
              Print Slip
            </button>
          </div>
        </div>
      )}

      <div className="filter-tabs" role="tablist">
        {[
          { id: 'all', label: `All (${counts.all})` },
          { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
          { id: 'completed', label: `Completed (${counts.completed})` },
          { id: 'cancelled', label: `Cancelled (${counts.cancelled})` },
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
        <div className="card">Loading appointments...</div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <p style={{ margin: '0 0 12px', color: '#64748b' }}>
            No appointments match this filter.
          </p>
          <Link to="/patient/doctors" className="btn btn-primary btn-sm">
            Book an Appointment →
          </Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filtered.map((appt) => {
            const doc = doctorMap.get(appt.doctor_id);
            const docName = doc?.users?.full_name || 'Doctor';
            const docSpec = doc?.specialization || 'Specialist';
            const isActive = appt.status === 'booked' || appt.status === 'rescheduled';

            return (
              <div
                key={appt.id}
                className="card"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 16,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      background: '#f1f5f9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#64748b',
                    }}
                  >
                    <DoctorIcon />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{docName}</div>
                    <div style={{ fontSize: 13, color: '#64748b', margin: '2px 0 6px' }}>
                      {docSpec} {doc?.contact ? `• ${doc.contact}` : ''}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13.5, fontWeight: 500 }}>
                        {formatDateTime(appt.slot_time)}
                      </span>
                      <Badge variant={STATUS_BADGE[appt.status] || 'neutral'}>
                        {appt.status}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setSlipAppt(appt)}
                  >
                    <PrintIcon />
                    <span>Print Ticket</span>
                  </button>
                  <a
                    href={buildWhatsAppShareUrl({
                      appointment: appt,
                      doctorName: docName,
                      specialization: docSpec,
                      patientName: user?.full_name || user?.email,
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-outline btn-sm"
                  >
                    Share on WhatsApp
                  </a>

                  {isActive && (
                    <>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyId === appt.id}
                        onClick={() => {
                          setRescheduleAppt(appt);
                          setNewSlotTime('');
                        }}
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        disabled={busyId === appt.id}
                        onClick={() => handleCancel(appt.id)}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(slipAppt)}
        title="Appointment Ticket / Booking Slip"
        onClose={() => setSlipAppt(null)}
      >
        {slipAppt && (
          <div>
            <div className="booking-slip" style={{ marginTop: 0 }}>
              <Badge variant="teal">Token: {getTokenCode(slipAppt.id)}</Badge>
              <div style={{ fontSize: 17, fontWeight: 700, marginTop: 10 }}>
                {doctorMap.get(slipAppt.doctor_id)?.users?.full_name || 'Doctor'} (
                {doctorMap.get(slipAppt.doctor_id)?.specialization || 'Specialist'})
              </div>
              <div style={{ fontSize: 14, color: '#334155', marginTop: 6 }}>
                <div>
                  <strong>Patient:</strong> {user?.full_name || user?.email}
                </div>
                <div>
                  <strong>Slot:</strong> {formatDateTime(slipAppt.slot_time)}
                </div>
                <div>
                  <strong>Status:</strong> {slipAppt.status}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }} className="no-print">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                Print / Save PDF
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  downloadBookingIcs({
                    appointment: slipAppt,
                    doctorName: doctorMap.get(slipAppt.doctor_id)?.users?.full_name,
                    specialization: doctorMap.get(slipAppt.doctor_id)?.specialization,
                    patientName: user?.full_name || user?.email,
                  })
                }
              >
                Download .ics
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(rescheduleAppt)}
        title="Reschedule Appointment"
        onClose={() => setRescheduleAppt(null)}
      >
        <form onSubmit={handleReschedule}>
          <div className="form-group">
            <label className="form-label" htmlFor="reschedule-slot">
              Choose New Date & Time
            </label>
            <input
              id="reschedule-slot"
              type="datetime-local"
              className="input"
              value={newSlotTime}
              onChange={(e) => setNewSlotTime(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={busyId === rescheduleAppt?.id}
          >
            {busyId === rescheduleAppt?.id ? 'Updating...' : 'Confirm Reschedule'}
          </button>
        </form>
      </Modal>
    </PatientLayout>
  );
}
