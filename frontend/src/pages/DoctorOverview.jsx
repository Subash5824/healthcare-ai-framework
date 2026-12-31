import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import Badge from '../components/Badge';
import ConsultationModal from '../components/ConsultationModal';
import DoctorLayout from '../components/DoctorLayout';
import { PatientRecordModal } from '../components/PatientRecordModal';
import { formatDateTime, getErrorMessage } from '../utils/booking';

function formatDoctorGreetingName(rawName) {
  const name = (rawName || 'Doctor').trim();
  const stripped = name.replace(/^Dr\.?\s+/i, '');
  return `Dr. ${stripped}`;
}

export default function DoctorOverview() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [doctor, setDoctor] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals
  const [consultAppt, setConsultAppt] = useState(null);
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [patientRecord, setPatientRecord] = useState(null);
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordError, setRecordError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, profRes, alertsRes, apptRes, patsRes] = await Promise.all([
        api.get('/doctor/stats'),
        api.get('/doctor/profile'),
        api.get('/doctor/alerts'),
        api.get('/appointment/mine'),
        api.get('/doctor/patients'),
      ]);
      setStats(statsRes.data);
      setDoctor(profRes.data?.doctor || null);
      setAlerts(alertsRes.data?.alerts || []);
      setAppointments(apptRes.data?.appointments || []);
      setPatients(Array.isArray(patsRes.data) ? patsRes.data : []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load doctor dashboard'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const patientMap = useMemo(() => {
    const map = new Map();
    for (const p of patients) map.set(p.patient_id, p);
    return map;
  }, [patients]);

  const nextAppointment = useMemo(() => {
    return (
      appointments
        .filter((a) => a.status === 'booked' || a.status === 'rescheduled')
        .sort((a, b) => new Date(a.slot_time) - new Date(b.slot_time))[0] || null
    );
  }, [appointments]);

  const escalatedPreview = useMemo(() => {
    const escalated = alerts.filter((a) => a.escalated);
    if (escalated.length > 0) return escalated.slice(0, 2);
    return alerts.filter((a) => !a.acknowledged).slice(0, 2);
  }, [alerts]);

  const openPatientRecord = async (patientId) => {
    setRecordModalOpen(true);
    setRecordLoading(true);
    setRecordError('');
    setPatientRecord(null);
    try {
      const res = await api.get(`/doctor/patient/${patientId}`);
      setPatientRecord(res.data);
    } catch (err) {
      setRecordError(getErrorMessage(err, 'Failed to load patient record'));
    } finally {
      setRecordLoading(false);
    }
  };

  const docName = formatDoctorGreetingName(doctor?.users?.full_name || user?.full_name);
  const todayLabel = new Date().toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <DoctorLayout
      title={`Good morning, ${docName}`}
      subtitle={`${doctor?.specialization || 'Clinical'} Department • Today: ${todayLabel}`}
    >
      {error && <div className="error-inline">{error}</div>}

      {loading ? (
        <div className="card">Loading clinical overview...</div>
      ) : (
        <>
          <div className="doctor-stats-grid">
            <div className="card stat-card">
              <div className="stat-label">Today&apos;s Appointments</div>
              <div className="stat-value">{stats?.today_appointments ?? 0}</div>
              <div className="stat-sub">Scheduled for today</div>
            </div>

            <div className="card stat-card">
              <div className="stat-label">Upcoming</div>
              <div className="stat-value">{stats?.upcoming ?? 0}</div>
              <div className="stat-sub">Booked &amp; rescheduled</div>
            </div>

            <div className="card stat-card">
              <div className="stat-label">Completed</div>
              <div className="stat-value" style={{ color: '#0f766e' }}>
                {stats?.completed ?? 0}
              </div>
              <div className="stat-sub">Consultations finished</div>
            </div>

            <div className="card stat-card">
              <div className="stat-label">Cancelled</div>
              <div className="stat-value" style={{ color: '#64748b' }}>
                {stats?.cancelled ?? 0}
              </div>
              <div className="stat-sub">Cancelled visits</div>
            </div>

            <div className="card stat-card">
              <div className="stat-label">Unacknowledged Alerts</div>
              <div className="stat-value" style={{ color: '#b45309' }}>
                {stats?.unacknowledged_alerts ?? 0}
              </div>
              <div className="stat-sub">Pending review</div>
            </div>

            <div className="card stat-card">
              <div className="stat-label">Escalated Alerts</div>
              <div className="stat-value" style={{ color: '#dc2626' }}>
                {stats?.escalated_alerts ?? 0}
              </div>
              <div className="stat-sub">&gt; 5 min unacknowledged</div>
            </div>
          </div>

          <div className="grid-2" style={{ marginTop: 18 }}>
            {/* Next Appointment Card */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Next Appointment</h2>
                <Link to="/doctor/appointments" className="btn btn-outline btn-sm">
                  View Appointments
                </Link>
              </div>

              {nextAppointment ? (
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#132238' }}>
                    {patientMap.get(nextAppointment.patient_id)?.full_name ||
                      `Patient #${String(nextAppointment.patient_id).slice(0, 8)}`}
                  </div>
                  <div style={{ fontSize: 13, color: '#64748b', margin: '4px 0 8px' }}>
                    {patientMap.get(nextAppointment.patient_id)?.email || ''}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                      {formatDateTime(nextAppointment.slot_time)}
                    </span>
                    <Badge variant="blue">{nextAppointment.status}</Badge>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openPatientRecord(nextAppointment.patient_id)}
                    >
                      Open Patient Record
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setConsultAppt(nextAppointment)}
                    >
                      Add Consultation
                    </button>
                  </div>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>
                  No active booked appointments in your queue.
                </p>
              )}
            </div>

            {/* Escalated Alerts Preview */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Escalated Alerts Preview</h2>
                <Link to="/doctor/alerts" className="btn btn-outline btn-sm">
                  Open Urgent Alerts
                </Link>
              </div>

              {escalatedPreview.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>
                  No active unacknowledged or escalated urgent alerts.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {escalatedPreview.map((al) => {
                    const pat = patientMap.get(al.patient_id);
                    return (
                      <div
                        key={al.id}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          border: '1px solid #fecaca',
                          background: '#fffafa',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <strong style={{ fontSize: 13.5, color: '#991b1b' }}>
                            {al.matched_pattern}
                          </strong>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {al.escalated && <Badge variant="red">ESCALATED</Badge>}
                            <Badge variant="amber">Pending</Badge>
                          </div>
                        </div>
                        <div style={{ fontSize: 13, color: '#334155', marginBottom: 4 }}>
                          {pat?.full_name ? `${pat.full_name}: ` : ''}&ldquo;{al.symptom_text}&rdquo;
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          {formatDateTime(al.created_at)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="card" style={{ marginTop: 18 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', marginBottom: 10 }}>
              QUICK ACTIONS
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Link to="/doctor/appointments" className="btn btn-outline btn-sm">
                View Appointments
              </Link>
              <Link to="/doctor/alerts" className="btn btn-outline btn-sm">
                Open Urgent Alerts
              </Link>
              <Link to="/doctor/availability" className="btn btn-outline btn-sm">
                Manage Availability
              </Link>
              <Link to="/doctor/patients" className="btn btn-outline btn-sm">
                Patient Records
              </Link>
            </div>
          </div>
        </>
      )}

      <ConsultationModal
        appointment={consultAppt}
        onClose={() => setConsultAppt(null)}
        onSaved={loadAll}
      />

      <PatientRecordModal
        open={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        record={patientRecord}
        loading={recordLoading}
        error={recordError}
      />
    </DoctorLayout>
  );
}
