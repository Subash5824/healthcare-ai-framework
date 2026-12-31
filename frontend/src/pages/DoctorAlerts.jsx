import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import Badge from '../components/Badge';
import DoctorLayout from '../components/DoctorLayout';
import { PatientRecordModal } from '../components/PatientRecordModal';
import { formatDateTime, getErrorMessage } from '../utils/booking';

export default function DoctorAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [patients, setPatients] = useState([]);
  const [filter, setFilter] = useState('all'); // all | unacknowledged | escalated | acknowledged
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [patientRecord, setPatientRecord] = useState(null);
  const [recordLoading, setRecordLoading] = useState(false);
  const [recordError, setRecordError] = useState('');

  useEffect(() => {
    let mounted = true;
    Promise.all([api.get('/doctor/alerts'), api.get('/doctor/patients')])
      .then(([alertsRes, patsRes]) => {
        if (!mounted) return;
        setAlerts(alertsRes.data?.alerts || []);
        setPatients(Array.isArray(patsRes.data) ? patsRes.data : []);
      })
      .catch((err) => {
        if (mounted) setError(getErrorMessage(err, 'Failed to load urgent alerts'));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const patientMap = useMemo(() => {
    const map = new Map();
    for (const p of patients) map.set(p.patient_id, p);
    return map;
  }, [patients]);

  const counts = useMemo(() => {
    const unack = alerts.filter((a) => !a.acknowledged).length;
    const escalated = alerts.filter((a) => a.escalated).length;
    const ack = alerts.filter((a) => a.acknowledged).length;
    return { all: alerts.length, unack, escalated, ack };
  }, [alerts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((a) => {
      if (filter === 'unacknowledged' && a.acknowledged) return false;
      if (filter === 'escalated' && !a.escalated) return false;
      if (filter === 'acknowledged' && !a.acknowledged) return false;
      if (!q) return true;
      const p = patientMap.get(a.patient_id);
      return (
        (a.matched_pattern || '').toLowerCase().includes(q) ||
        (a.symptom_text || '').toLowerCase().includes(q) ||
        (p?.full_name || '').toLowerCase().includes(q)
      );
    });
  }, [alerts, filter, search, patientMap]);

  const openPatient = async (patientId) => {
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

  return (
    <DoctorLayout
      title="Urgent Alerts & Triage Queue"
      subtitle="Critical symptoms detected by AI triage requiring clinical review"
    >
      {error && <div className="error-inline">{error}</div>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <div className="filter-tabs" style={{ marginBottom: 0 }} role="tablist">
          {[
            { id: 'all', label: `All (${counts.all})` },
            { id: 'unacknowledged', label: `Unacknowledged (${counts.unack})` },
            { id: 'escalated', label: `Escalated (${counts.escalated})` },
            { id: 'acknowledged', label: `Acknowledged (${counts.ack})` },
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
          placeholder="Search patient or pattern..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="card">Loading urgent alerts...</div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ color: '#64748b' }}>
          No urgent alerts match this filter.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filtered.map((al) => {
            const pat = patientMap.get(al.patient_id);
            const isEsc = Boolean(al.escalated);
            return (
              <div
                key={al.id}
                className="card"
                style={{
                  borderColor: isEsc ? '#fecaca' : al.acknowledged ? '#e2e8f0' : '#fde68a',
                  background: isEsc ? '#fffafa' : '#ffffff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16, color: '#132238' }}>
                      {pat?.full_name || `Patient #${String(al.patient_id).slice(0, 8)}`}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                      Raised: {formatDateTime(al.created_at)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {isEsc && <Badge variant="red">ESCALATED</Badge>}
                    <Badge variant={al.acknowledged ? 'green' : 'amber'}>
                      {al.acknowledged ? 'Acknowledged' : 'Unacknowledged'}
                    </Badge>
                  </div>
                </div>

                <div style={{ margin: '12px 0' }}>
                  <span className="badge badge-red" style={{ marginBottom: 8 }}>
                    Pattern Matched: {al.matched_pattern}
                  </span>
                  <div style={{ fontSize: 14, color: '#0f172a', marginTop: 6 }}>
                    &ldquo;{al.symptom_text}&rdquo;
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: 12.5, color: '#64748b' }}>
                    Notification status: {al.notification_status || 'pending'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openPatient(al.patient_id)}
                  >
                    Open Patient
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div
        className="card"
        style={{
          marginTop: 18,
          background: '#eff6ff',
          borderColor: '#bfdbfe',
          color: '#1e3a8a',
          fontSize: 13.5,
        }}
      >
        Only Admin can acknowledge alerts. Medical practitioners review patient records and
        coordinate clinical follow-up.
      </div>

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
