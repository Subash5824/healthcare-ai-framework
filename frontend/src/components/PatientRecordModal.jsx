import React, { useState } from 'react';
import { formatDateTime } from '../utils/booking';
import Badge from './Badge';
import Modal from './Modal';

export function PatientRecordDetail({ record, loading, error }) {
  const [tab, setTab] = useState('overview');

  if (loading) {
    return <div style={{ padding: 16, color: '#64748b' }}>Loading patient record...</div>;
  }
  if (error) {
    return <div className="error-inline">{error}</div>;
  }
  if (!record?.patient) {
    return <div style={{ padding: 16, color: '#64748b' }}>Select a patient to view records.</div>;
  }

  const { patient, appointments = [], consultations = [], timeline = [], alerts = [] } = record;
  const fullName = patient.users?.full_name || 'Patient';
  const email = patient.users?.email || 'No email';

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18, color: '#132238' }}>{fullName}</h3>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
            {email} • Age: {patient.age ?? 'Not set'} • Gender: {patient.gender || 'Not set'}
          </div>
        </div>
        <Badge variant="teal">ID: {String(patient.id).slice(0, 8).toUpperCase()}</Badge>
      </div>

      <div className="filter-tabs" role="tablist">
        {[
          { id: 'overview', label: 'Profile & Summary' },
          { id: 'timeline', label: `Timeline (${timeline.length})` },
          { id: 'consultations', label: `Consultations (${consultations.length})` },
          { id: 'alerts', label: `Alerts (${alerts.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`filter-tab ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: 14, background: '#f8fafc' }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6 }}>
              Medical History
            </div>
            <div style={{ fontSize: 13.5, color: '#334155' }}>
              {patient.medical_history || 'No medical history reported.'}
            </div>
          </div>

          <div className="card" style={{ padding: 14 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>
              Appointments ({appointments.length})
            </div>
            {appointments.length === 0 ? (
              <div style={{ fontSize: 13, color: '#64748b' }}>No appointments recorded.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {appointments.map((a) => (
                  <div
                    key={a.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 13,
                      borderBottom: '1px solid #f1f5f9',
                      paddingBottom: 6,
                    }}
                  >
                    <span>{formatDateTime(a.slot_time)}</span>
                    <Badge
                      variant={
                        a.status === 'completed'
                          ? 'green'
                          : a.status === 'cancelled'
                          ? 'red'
                          : 'blue'
                      }
                    >
                      {a.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'timeline' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {timeline.length === 0 ? (
            <div style={{ fontSize: 13.5, color: '#64748b' }}>No timeline events found.</div>
          ) : (
            timeline.map((ev) => (
              <div key={ev.id} className="card" style={{ padding: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                  <Badge variant={ev.event_type === 'urgent_alert' ? 'red' : 'teal'}>
                    {ev.event_type.replace(/_/g, ' ')}
                  </Badge>
                  <span style={{ fontSize: 12, color: '#64748b' }}>
                    {formatDateTime(ev.created_at)}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: '#334155' }}>
                  {ev.event_data ? JSON.stringify(ev.event_data) : 'Event recorded'}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'consultations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {consultations.length === 0 ? (
            <div style={{ fontSize: 13.5, color: '#64748b' }}>
              No consultations recorded by you for this patient yet.
            </div>
          ) : (
            consultations.map((c) => (
              <div key={c.id} className="card" style={{ padding: 14 }}>
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>
                  {formatDateTime(c.created_at)}
                </div>
                <div style={{ fontSize: 13.5, marginBottom: 4 }}>
                  <strong>Notes:</strong> {c.notes || '—'}
                </div>
                <div style={{ fontSize: 13.5, marginBottom: 4 }}>
                  <strong>Prescription:</strong> {c.prescription || '—'}
                </div>
                <div style={{ fontSize: 13.5 }}>
                  <strong>Follow-up:</strong> {c.follow_up || '—'}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'alerts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {alerts.length === 0 ? (
            <div style={{ fontSize: 13.5, color: '#64748b' }}>No urgent alerts for this patient.</div>
          ) : (
            alerts.map((al) => (
              <div key={al.id} className="card" style={{ padding: 14, borderColor: '#fecaca' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <Badge variant="red">{al.matched_pattern}</Badge>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {al.escalated && <Badge variant="red">ESCALATED</Badge>}
                    <Badge variant={al.acknowledged ? 'green' : 'amber'}>
                      {al.acknowledged ? 'Acknowledged' : 'Pending'}
                    </Badge>
                  </div>
                </div>
                <div style={{ fontSize: 13.5, color: '#334155', marginBottom: 4 }}>
                  &ldquo;{al.symptom_text}&rdquo;
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Raised: {formatDateTime(al.created_at)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function PatientRecordModal({ open, onClose, record, loading, error }) {
  return (
    <Modal open={open} title="Patient Clinical Record" onClose={onClose}>
      <PatientRecordDetail record={record} loading={loading} error={error} />
    </Modal>
  );
}
