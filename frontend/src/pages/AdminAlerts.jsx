import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import AdminLayout from '../components/AdminLayout';
import Badge from '../components/Badge';
import { AlertTriangleIcon } from '../components/Icons';
import { formatDateTime, getErrorMessage } from '../utils/booking';

const ALERT_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unacknowledged', label: 'Pending / Unacknowledged' },
  { key: 'escalated', label: 'Escalated' },
  { key: 'acknowledged', label: 'Reviewed / Acknowledged' },
];

const STATUS_BADGE = {
  pending: 'amber',
  assigned: 'green',
  non_urgent: 'neutral',
  resolved: 'blue',
};

export default function AdminAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctorByAlert, setSelectedDoctorByAlert] = useState({});
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [alertsRes, doctorsRes] = await Promise.all([
        api.get('/admin/alerts'),
        api.get('/admin/doctors'),
      ]);
      const fetchedAlerts = alertsRes.data?.alerts || [];
      const fetchedDoctors = doctorsRes.data?.doctors || [];
      setAlerts(fetchedAlerts);
      setDoctors(fetchedDoctors);

      if (fetchedDoctors.length > 0) {
        setSelectedDoctorByAlert((prev) => {
          const next = { ...prev };
          for (const a of fetchedAlerts) {
            if (!next[a.id]) {
              next[a.id] = a.assigned_doctor_id || fetchedDoctors[0].id;
            }
          }
          return next;
        });
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load urgent alerts.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const counts = useMemo(() => {
    return {
      all: alerts.length,
      unacknowledged: alerts.filter((a) => !a.acknowledged).length,
      escalated: alerts.filter((a) => a.escalated).length,
      acknowledged: alerts.filter((a) => a.acknowledged).length,
    };
  }, [alerts]);

  const filteredAlerts = useMemo(() => {
    if (filter === 'unacknowledged') return alerts.filter((a) => !a.acknowledged);
    if (filter === 'escalated') return alerts.filter((a) => a.escalated);
    if (filter === 'acknowledged') return alerts.filter((a) => a.acknowledged);
    return alerts;
  }, [alerts, filter]);

  const handleAcknowledge = async (alertId) => {
    setBusyId(`ack-${alertId}`);
    setError('');
    setNotice('');
    try {
      await api.post(`/admin/alerts/${alertId}/acknowledge`);
      setNotice('Urgent alert acknowledged and escalation cleared.');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to acknowledge alert.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignDoctor = async (alertId) => {
    const doctorId = selectedDoctorByAlert[alertId];
    if (!doctorId) {
      setError('Please select a doctor before assigning.');
      return;
    }
    setBusyId(`assign-${alertId}`);
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/admin/urgent-alerts/${alertId}/assign`, {
        doctor_id: doctorId,
      });
      setNotice(
        `Doctor assigned and notified (Email: ${res.data?.doctor_notified || 'dispatched'}).`
      );
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to assign doctor to urgent alert.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkNonUrgent = async (alertId) => {
    setBusyId(`nonurgent-${alertId}`);
    setError('');
    setNotice('');
    try {
      await api.post(`/admin/urgent-alerts/${alertId}/mark-non-urgent`);
      setNotice('Alert marked as non-urgent and closed.');
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to mark alert as non-urgent.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleNotifyAgain = async (alertId) => {
    setBusyId(`notify-${alertId}`);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/admin/notify-urgent', { alert_id: alertId });
      setNotice(`Staff re-notified. Delivery status: ${res.data?.notification_status || 'dispatched'}`);
      await loadData();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to dispatch urgent notification.'));
    } finally {
      setBusyId(null);
    }
  };

  const formatQaSummary = (qa) => {
    if (!qa || typeof qa !== 'object') return null;
    const parts = [];
    if (qa.severe_now !== undefined) parts.push(`Severe now: ${qa.severe_now ? 'Yes' : 'No'}`);
    if (qa.sudden_worsening !== undefined)
      parts.push(`Sudden/worse: ${qa.sudden_worsening ? 'Yes' : 'No'}`);
    if (qa.breathing_or_consciousness !== undefined)
      parts.push(`Breathless/dizzy: ${qa.breathing_or_consciousness ? 'Yes' : 'No'}`);
    return { score: qa.score ?? null, parts };
  };

  return (
    <AdminLayout
      title="Urgent Alerts &amp; Escalation Monitor"
      subtitle="Verify urgent triage requests, call back patients, assign doctors, or mark non-urgent"
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <section className="card">
        <div className="toolbar-row">
          <div className="filter-pills">
            {ALERT_FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`filter-pill ${filter === item.key ? 'is-active' : ''}`}
                onClick={() => setFilter(item.key)}
              >
                {item.label} ({counts[item.key]})
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadData}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {loading && alerts.length === 0 ? (
          <p className="table-empty">Loading urgent alerts...</p>
        ) : filteredAlerts.length === 0 ? (
          <div className="empty-box">
            <strong>No alerts in this view.</strong>
            <p>All emergency triage alerts matching this filter are clear.</p>
          </div>
        ) : (
          <div className="alerts-list">
            {filteredAlerts.map((alert) => {
              const isEsc = Boolean(alert.escalated);
              const isAck = Boolean(alert.acknowledged);
              const statusVal = alert.status || (isAck ? 'resolved' : 'pending');
              const qaInfo = formatQaSummary(alert.qa_answers);
              const hist = alert.history_counts;
              const patientLabel =
                alert.patient?.full_name ||
                `Patient #${alert.patient_id ? alert.patient_id.slice(0, 8) : 'Unknown'}`;

              return (
                <article
                  key={alert.id}
                  className={`admin-alert-card ${isEsc ? 'is-escalated' : isAck ? 'is-acked' : ''}`}
                >
                  <div className="admin-alert-body">
                    <div className="admin-alert-badges">
                      <Badge variant="red">
                        <AlertTriangleIcon /> Pattern: {alert.matched_pattern || 'Urgent'}
                      </Badge>
                      <Badge variant={STATUS_BADGE[statusVal] || 'neutral'}>
                        Status: {statusVal.replace('_', ' ')}
                      </Badge>
                      {isEsc && <Badge variant="red">ESCALATED (&gt;5m)</Badge>}
                      <Badge variant={isAck ? 'green' : 'amber'}>
                        {isAck ? 'Acknowledged' : 'Pending Review'}
                      </Badge>
                      <span className="mono-chip">{patientLabel}</span>
                      {hist && (
                        <Badge variant="blue">
                          History: {hist.total_symptom_logs} checks • {hist.urgent_alerts_count}{' '}
                          alerts • {hist.total_appointments} visits
                        </Badge>
                      )}
                    </div>

                    <p className="admin-alert-symptom">
                      &ldquo;{alert.symptom_text || 'No raw symptom text logged.'}&rdquo;
                    </p>

                    {alert.callback_phone && (
                      <div className="alert-callback-row">
                        <span>Callback Phone:</span>
                        <a href={`tel:${alert.callback_phone}`} className="callback-tel-link">
                          Call {alert.callback_phone}
                        </a>
                      </div>
                    )}

                    {qaInfo && (
                      <div className="alert-qa-summary">
                        <strong>Quick Q&amp;A (Score: {qaInfo.score ?? 'N/A'}/3):</strong>{' '}
                        {qaInfo.parts.length > 0 ? qaInfo.parts.join(' • ') : 'Submitted'}
                      </div>
                    )}

                    {alert.assigned_doctor && (
                      <div className="alert-assigned-note">
                        Assigned Doctor:{' '}
                        <strong>
                          {alert.assigned_doctor.full_name || 'Doctor'} (
                          {alert.assigned_doctor.specialization})
                        </strong>
                        {alert.assigned_at ? ` • ${formatDateTime(alert.assigned_at)}` : ''}
                      </div>
                    )}

                    <div className="admin-alert-meta">
                      <span>Triggered: {formatDateTime(alert.created_at)}</span>
                      <span>
                        Notification Status:{' '}
                        <strong>{alert.notification_status || 'pending'}</strong>
                      </span>
                      {alert.acknowledged_at && (
                        <span>Acked At: {formatDateTime(alert.acknowledged_at)}</span>
                      )}
                    </div>

                    {statusVal === 'pending' && (
                      <div className="admin-assign-bar">
                        <select
                          className="form-input form-input-compact"
                          value={selectedDoctorByAlert[alert.id] || ''}
                          onChange={(e) =>
                            setSelectedDoctorByAlert((prev) => ({
                              ...prev,
                              [alert.id]: e.target.value,
                            }))
                          }
                          aria-label="Select doctor to assign"
                        >
                          {doctors.map((doc) => (
                            <option key={doc.id} value={doc.id}>
                              {doc.users?.full_name || doc.users?.email || 'Doctor'} (
                              {doc.specialization})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleAssignDoctor(alert.id)}
                          disabled={busyId === `assign-${alert.id}` || doctors.length === 0}
                        >
                          {busyId === `assign-${alert.id}`
                            ? 'Assigning...'
                            : 'Assign & Notify Doctor'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleMarkNonUrgent(alert.id)}
                          disabled={busyId === `nonurgent-${alert.id}`}
                        >
                          {busyId === `nonurgent-${alert.id}`
                            ? 'Updating...'
                            : 'Mark as Non-Urgent'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="admin-alert-actions">
                    {!isAck && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleAcknowledge(alert.id)}
                        disabled={busyId === `ack-${alert.id}`}
                      >
                        {busyId === `ack-${alert.id}` ? 'Acknowledging...' : 'Acknowledge'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleNotifyAgain(alert.id)}
                      disabled={busyId === `notify-${alert.id}`}
                    >
                      {busyId === `notify-${alert.id}` ? 'Notifying...' : 'Notify Again'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
