import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import Badge from '../components/Badge';
import { PrintIcon, SpeakerIcon } from '../components/Icons';
import PatientLayout from '../components/PatientLayout';
import {
  buildWhatsAppShareUrl,
  formatDateTime,
  getErrorMessage,
  isToday,
  speakText,
} from '../utils/booking';

export default function PatientOverview() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [timeline, setTimeline] = useState({ events: [], trend_summary: [] });
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Profile edit state
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [form, setForm] = useState({
    full_name: '',
    age: '',
    gender: '',
    medical_history: '',
  });

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    let mounted = true;
    async function loadOverview() {
      setLoading(true);
      setError('');
      try {
        const [profRes, apptRes, docRes, tlRes, rxRes] = await Promise.all([
          api.get('/patient/profile'),
          api.get('/appointment/mine'),
          api.get('/patient/doctors'),
          api.get('/patient/timeline'),
          api.get('/patient/prescriptions'),
        ]);

        if (!mounted) return;
        const prof = profRes.data?.profile || null;
        setProfile(prof);
        setForm({
          full_name: prof?.users?.full_name || user?.full_name || '',
          age: prof?.age ?? '',
          gender: prof?.gender || '',
          medical_history: prof?.medical_history || '',
        });
        setAppointments(apptRes.data?.appointments || []);
        setDoctors(docRes.data?.doctors || []);
        setTimeline({
          events: tlRes.data?.events || [],
          trend_summary: tlRes.data?.trend_summary || [],
        });
        setPrescriptions(Array.isArray(rxRes.data) ? rxRes.data : []);
      } catch (err) {
        if (mounted) setError(getErrorMessage(err, 'Failed to load overview'));
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadOverview();
    return () => {
      mounted = false;
    };
  }, [user?.full_name]);

  const doctorMap = useMemo(() => {
    const map = new Map();
    for (const d of doctors) map.set(d.id, d);
    return map;
  }, [doctors]);

  const upcomingAppointments = useMemo(() => {
    const now = Date.now();
    return appointments
      .filter(
        (a) =>
          (a.status === 'booked' || a.status === 'rescheduled') &&
          new Date(a.slot_time).getTime() >= now
      )
      .sort((a, b) => new Date(a.slot_time) - new Date(b.slot_time));
  }, [appointments]);

  const nextAppt = upcomingAppointments[0] || null;
  const nextDoc = nextAppt ? doctorMap.get(nextAppt.doctor_id) : null;
  const todayAppt = upcomingAppointments.find((a) => isToday(a.slot_time)) || null;
  const todayDoc = todayAppt ? doctorMap.get(todayAppt.doctor_id) : null;

  const recentSymptomEvent = useMemo(() => {
    return (timeline.events || []).find((ev) =>
      [
        'symptom_submitted',
        'agent_recommendation',
        'urgent_alert',
        'urgent_request_sent_to_admin',
        'urgent_doctor_assigned',
        'urgent_marked_non_urgent',
      ].includes(ev.event_type)
    );
  }, [timeline.events]);

  const latestPrescription = prescriptions[0] || null;

  // Dynamic setup checklist progress
  const step1Done = Boolean(recentSymptomEvent);
  const step2Done = Boolean(profile?.age || profile?.gender || profile?.medical_history);
  const step3Done = appointments.length > 0;
  const doneCount = [step1Done, step2Done, step3Done].filter(Boolean).length;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg('');
    setError('');
    try {
      const payload = {
        full_name: form.full_name.trim(),
        age: form.age !== '' ? Number(form.age) : null,
        gender: form.gender || null,
        medical_history: form.medical_history.trim(),
      };
      const res = await api.put('/patient/profile', payload);
      const updated = res.data?.profile;
      setProfile(updated);
      updateUser({ full_name: updated?.users?.full_name || form.full_name.trim() });
      setEditing(false);
      setSaveMsg('Profile updated successfully.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update profile'));
    } finally {
      setSaving(false);
    }
  };

  const displayName = profile?.users?.full_name || user?.full_name || 'Patient';

  return (
    <PatientLayout
      title="Profile & Overview"
      subtitle={`Welcome back, ${displayName}`}
    >
      {error && <div className="error-inline">{error}</div>}
      {saveMsg && <div className="success-inline">{saveMsg}</div>}

      {todayAppt && (
        <div className="banner-amber">
          <span>
            Upcoming Appointment Today • {formatDateTime(todayAppt.slot_time)} with{' '}
            {todayDoc?.users?.full_name || 'Assigned Doctor'} (
            {todayDoc?.specialization || 'Specialist'})
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {todayDoc?.contact && (
              <a href={`tel:${todayDoc.contact}`} className="btn btn-outline btn-sm">
                Call Desk
              </a>
            )}
            <Link to="/patient/appointments" className="btn btn-outline btn-sm">
              View Slip
            </Link>
          </div>
        </div>
      )}

      <div className="overview-top">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Welcome to SymptoCare AI, {displayName}</h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                Complete your quick setup checklist to get tailored symptom guidance and faster booking.
              </p>
            </div>
            <Badge variant="teal">{doneCount} of 3 done</Badge>
          </div>

          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${(doneCount / 3) * 100}%` }} />
          </div>

          <div className="checklist-grid">
            <div
              className={`checklist-item ${step1Done ? 'is-done' : ''}`}
              onClick={() => navigate('/patient/symptoms')}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: '#0f766e' }}>
                {step1Done ? '✓ ' : ''}Step 1
              </div>
              <div style={{ fontWeight: 600, fontSize: 13.5, margin: '4px 0 2px' }}>
                Check Symptoms
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                Describe how you feel to match a specialist
              </div>
            </div>

            <div
              className={`checklist-item ${step2Done ? 'is-done' : ''}`}
              onClick={() => setEditing(true)}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: '#0f766e' }}>
                {step2Done ? '✓ ' : ''}Step 2
              </div>
              <div style={{ fontWeight: 600, fontSize: 13.5, margin: '4px 0 2px' }}>
                Complete Profile
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                Add age, gender, and medical history
              </div>
            </div>

            <div
              className={`checklist-item ${step3Done ? 'is-done' : ''}`}
              onClick={() => navigate('/patient/doctors')}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: '#0f766e' }}>
                {step3Done ? '✓ ' : ''}Step 3
              </div>
              <div style={{ fontWeight: 600, fontSize: 13.5, margin: '4px 0 2px' }}>
                Book Appointment
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                Reserve an open slot with a matched doctor
              </div>
            </div>
          </div>
        </div>

        <div className="hero-teal-card">
          <div>
            <h2>Start Symptom Check</h2>
            <p>
              Describe how you feel to screen for urgent signs, match a specialist, and reserve an
              open slot.
            </p>
          </div>
          <div>
            <button
              type="button"
              className="btn btn-white btn-block"
              onClick={() => navigate('/patient/symptoms')}
            >
              Start Symptom Check →
            </button>
            <div className="hero-sub-links">
              <Link to="/patient/doctors">Book Directly</Link>
              <span>•</span>
              <Link to="/patient/timeline">View Timeline</Link>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card">Loading your patient dashboard...</div>
      ) : (
        <div className="grid-3">
          {/* Card 1: Next Appointment */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Next Appointment</h3>
              {nextAppt && <Badge variant="blue">{nextAppt.status}</Badge>}
            </div>
            {nextAppt ? (
              <>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                  {nextDoc?.users?.full_name || 'Doctor Assigned'} ({nextDoc?.specialization || 'Specialist'})
                </div>
                <div style={{ fontSize: 13, color: '#475569', marginBottom: 14 }}>
                  Slot: {formatDateTime(nextAppt.slot_time)}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link to="/patient/appointments" className="btn btn-outline btn-sm">
                    <PrintIcon />
                    <span>View / Print</span>
                  </Link>
                  <a
                    href={buildWhatsAppShareUrl({
                      appointment: nextAppt,
                      doctorName: nextDoc?.users?.full_name,
                      specialization: nextDoc?.specialization,
                      patientName: displayName,
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-outline btn-sm"
                  >
                    Share Summary
                  </a>
                </div>
              </>
            ) : (
              <>
                <p style={{ fontSize: 13.5, color: '#64748b', marginTop: 0 }}>
                  No upcoming appointments scheduled.
                </p>
                <Link to="/patient/doctors" className="btn btn-teal-outline btn-sm">
                  Book Directly →
                </Link>
              </>
            )}
          </div>

          {/* Card 2: Recent Check */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Recent Check</h3>
              {recentSymptomEvent && (
                <Badge variant={recentSymptomEvent.event_type === 'urgent_alert' ? 'red' : 'teal'}>
                  {recentSymptomEvent.event_type === 'urgent_alert' ? 'Urgent' : 'Screened'}
                </Badge>
              )}
            </div>
            {recentSymptomEvent ? (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 4 }}>
                  {recentSymptomEvent.event_type === 'urgent_alert'
                    ? `Urgent Alert: ${recentSymptomEvent.event_data?.matched_pattern || 'Flagged'}`
                    : `Matched Specialty: ${recentSymptomEvent.event_data?.specialty || 'General Medicine'}`}
                </div>
                <div style={{ fontSize: 12.5, color: '#64748b', marginBottom: 14 }}>
                  {recentSymptomEvent.event_data?.confidence != null
                    ? `Confidence: ${Math.round(recentSymptomEvent.event_data.confidence * 100)}% • `
                    : ''}
                  {formatDateTime(recentSymptomEvent.created_at)}
                </div>
                <Link to="/patient/symptoms" className="btn btn-outline btn-sm">
                  Check Symptoms Again
                </Link>
              </>
            ) : (
              <>
                <p style={{ fontSize: 13.5, color: '#64748b', marginTop: 0 }}>
                  No symptom checks recorded yet.
                </p>
                <Link to="/patient/symptoms" className="btn btn-teal-outline btn-sm">
                  Run First Check →
                </Link>
              </>
            )}
          </div>

          {/* Card 3: Prescriptions */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Prescriptions</h3>
              <Badge variant="neutral">{prescriptions.length} total</Badge>
            </div>
            {latestPrescription ? (
              <>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
                  {latestPrescription.prescription || 'Consultation Note'}
                </div>
                <div style={{ fontSize: 12.5, color: '#64748b', marginBottom: 8 }}>
                  {latestPrescription.doctor_name || 'Doctor'} ({latestPrescription.specialization || 'Care'}) •{' '}
                  {formatDateTime(latestPrescription.created_at)}
                </div>
                {latestPrescription.follow_up && (
                  <div style={{ fontSize: 12.5, color: '#475569', marginBottom: 10 }}>
                    Follow-up: {latestPrescription.follow_up}
                  </div>
                )}
                {speechSupported && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() =>
                      speakText(
                        `Prescription from ${latestPrescription.doctor_name || 'your doctor'}. ${
                          latestPrescription.prescription || ''
                        }. ${latestPrescription.follow_up || ''}`
                      )
                    }
                  >
                    <SpeakerIcon />
                    <span>Read Aloud</span>
                  </button>
                )}
              </>
            ) : (
              <p style={{ fontSize: 13.5, color: '#64748b', margin: 0 }}>
                No prescriptions issued yet. Completed doctor consultations appear here.
              </p>
            )}
          </div>

          {/* Card 4: Timeline Events */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Timeline Events</h3>
              <Badge variant="neutral">{timeline.events.length} total</Badge>
            </div>
            {timeline.events.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {timeline.events.slice(0, 3).map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      fontSize: 12.5,
                      paddingBottom: 6,
                      borderBottom: '1px solid #f1f5f9',
                    }}
                  >
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>
                      {ev.event_type.replace(/_/g, ' ')}
                    </div>
                    <div style={{ color: '#64748b' }}>{formatDateTime(ev.created_at)}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 13.5, color: '#64748b' }}>No timeline events recorded yet.</p>
            )}
            <Link to="/patient/timeline" className="auth-link-btn" style={{ fontSize: 13 }}>
              View Full Health Timeline →
            </Link>
          </div>

          {/* Card 5: Recurring Symptoms */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Recurring Symptoms</h3>
              <Badge variant={timeline.trend_summary.length > 0 ? 'amber' : 'green'}>
                30-day window
              </Badge>
            </div>
            {timeline.trend_summary.length > 0 ? (
              <>
                <div className="chip-row" style={{ marginTop: 0, marginBottom: 12 }}>
                  {timeline.trend_summary.map((t) => (
                    <Badge key={t.specialty} variant="amber">
                      Recurring: {t.specialty} ×{t.count}
                    </Badge>
                  ))}
                </div>
                <p style={{ fontSize: 12.5, color: '#64748b', margin: 0 }}>
                  Repeated checks in the same specialty over the last 30 days. Consider booking a
                  specialist follow-up.
                </p>
              </>
            ) : (
              <p style={{ fontSize: 13.5, color: '#64748b', margin: 0 }}>
                No recurring symptom patterns detected in the last 30 days.
              </p>
            )}
          </div>

          {/* Card 6: Patient Profile & Medical History */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Patient Profile</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setEditing((prev) => !prev)}
              >
                {editing ? 'Cancel' : 'Edit Profile'}
              </button>
            </div>

            {!editing ? (
              <div style={{ fontSize: 13.5, lineHeight: 1.7, color: '#334155' }}>
                <div>
                  <strong>Name:</strong> {profile?.users?.full_name || 'Not set'}
                </div>
                <div>
                  <strong>Age:</strong> {profile?.age ?? 'Not set'} • <strong>Gender:</strong>{' '}
                  {profile?.gender || 'Not set'}
                </div>
                <div>
                  <strong>Medical History:</strong>{' '}
                  {profile?.medical_history || 'None reported'}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile}>
                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input
                    className="input"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  />
                </div>
                <div className="form-row-2">
                  <div className="form-group">
                    <label className="form-label">Age</label>
                    <input
                      type="number"
                      min="0"
                      max="120"
                      className="input"
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Gender</label>
                    <select
                      className="select"
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    >
                      <option value="">Not set</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Medical History</label>
                  <input
                    className="input"
                    placeholder="Allergies, chronic conditions..."
                    value={form.medical_history}
                    onChange={(e) => setForm({ ...form, medical_history: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm btn-block" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </PatientLayout>
  );
}
