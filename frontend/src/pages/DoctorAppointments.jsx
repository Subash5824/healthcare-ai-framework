import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import Badge from '../components/Badge';
import ConsultationModal from '../components/ConsultationModal';
import DoctorLayout from '../components/DoctorLayout';
import Modal from '../components/Modal';
import { PatientRecordModal } from '../components/PatientRecordModal';
import { formatDateTime, getErrorMessage, getTokenCode } from '../utils/booking';

const STATUS_VARIANT = {
  booked: 'blue',
  rescheduled: 'amber',
  completed: 'green',
  cancelled: 'red',
};

export default function DoctorAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [filter, setFilter] = useState('all'); // all | booked | completed | cancelled
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Modals
  const [consultAppt, setConsultAppt] = useState(null);
  const [rescheduleAppt, setRescheduleAppt] = useState(null);
  const [newSlot, setNewSlot] = useState('');
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [patientRecord, setPatientRecord] = useState(null);
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordError, setRecordError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [apptRes, patRes] = await Promise.all([
        api.get('/appointment/mine'),
        api.get('/doctor/patients'),
      ]);
      setAppointments(apptRes.data?.appointments || []);
      setPatients(Array.isArray(patRes.data) ? patRes.data : []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load appointments'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const patientMap = useMemo(() => {
    const map = new Map();
    for (const p of patients) map.set(p.patient_id, p);
    return map;
  }, [patients]);

  const counts = useMemo(() => {
    const booked = appointments.filter(
      (a) => a.status === 'booked' || a.status === 'rescheduled'
    ).length;
    const completed = appointments.filter((a) => a.status === 'completed').length;
    const cancelled = appointments.filter((a) => a.status === 'cancelled').length;
    return { all: appointments.length, booked, completed, cancelled };
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments.filter((a) => {
      if (filter === 'booked' && a.status !== 'booked' && a.status !== 'rescheduled') return false;
      if (filter === 'completed' && a.status !== 'completed') return false;
      if (filter === 'cancelled' && a.status !== 'cancelled') return false;
      if (!q) return true;
      const p = patientMap.get(a.patient_id);
      const name = (p?.full_name || '').toLowerCase();
      const email = (p?.email || '').toLowerCase();
      return name.includes(q) || email.includes(q) || a.id.toLowerCase().includes(q);
    });
  }, [appointments, filter, search, patientMap]);

  const openPatient = async (patientId) => {
    setRecordModalOpen(true);
    setRecordLoading(true);
    setRecordError('');
    setPatientRecord(null);
    try {
      const res = await api.get(`/doctor/patient/${patientId}`);
      setPatientRecord(res.data);
    } catch (err) {
      setRecordError(getErrorMessage(err, 'Failed to load patient details'));
    } finally {
      setRecordLoading(false);
    }
  };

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
    if (!rescheduleAppt || !newSlot) return;
    setBusyId(rescheduleAppt.id);
    setError('');
    try {
      await api.put(`/appointment/${rescheduleAppt.id}/reschedule`, {
        slot_time: new Date(newSlot).toISOString(),
      });
      setRescheduleAppt(null);
      setNewSlot('');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to reschedule appointment'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DoctorLayout
      title="My Appointments"
      subtitle="Manage patient queue, consultations, and appointment history"
    >
      {error && <div className="error-inline">{error}</div>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
        <div className="filter-tabs" style={{ marginBottom: 0 }} role="tablist">
          {[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'booked', label: `Booked (${counts.booked})` },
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

        <input
          type="search"
          className="input"
          style={{ maxWidth: 280 }}
          placeholder="Search patient name or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="card">Loading appointments...</div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ color: '#64748b' }}>
          No appointments match this filter.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filtered.map((appt) => {
            const p = patientMap.get(appt.patient_id);
            const isBooked = appt.status === 'booked' || appt.status === 'rescheduled';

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
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 16 }}>
                      {p?.full_name || `Patient #${String(appt.patient_id).slice(0, 8)}`}
                    </strong>
                    <Badge variant={STATUS_VARIANT[appt.status] || 'neutral'}>
                      {appt.status}
                    </Badge>
                    <Badge variant="neutral">Token: {getTokenCode(appt.id)}</Badge>
                  </div>
                  <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                    {p?.email ? `${p.email} • ` : ''}
                    Slot: <strong>{formatDateTime(appt.slot_time)}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => openPatient(appt.patient_id)}
                  >
                    View Patient
                  </button>

                  {isBooked && (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setConsultAppt(appt)}
                      >
                        Add Consultation
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyId === appt.id}
                        onClick={() => {
                          setRescheduleAppt(appt);
                          setNewSlot('');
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

      <ConsultationModal
        appointment={consultAppt}
        onClose={() => setConsultAppt(null)}
        onSaved={loadData}
      />

      <PatientRecordModal
        open={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        record={patientRecord}
        loading={recordLoading}
        error={recordError}
      />

      <Modal
        open={Boolean(rescheduleAppt)}
        title="Reschedule Patient Appointment"
        onClose={() => setRescheduleAppt(null)}
      >
        <form onSubmit={handleReschedule}>
          <div className="form-group">
            <label className="form-label" htmlFor="doc-reschedule-dt">
              New Slot Date &amp; Time
            </label>
            <input
              id="doc-reschedule-dt"
              type="datetime-local"
              className="input"
              value={newSlot}
              onChange={(e) => setNewSlot(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={busyId === rescheduleAppt?.id}>
            {busyId === rescheduleAppt?.id ? 'Updating...' : 'Confirm Reschedule'}
          </button>
        </form>
      </Modal>
    </DoctorLayout>
  );
}
