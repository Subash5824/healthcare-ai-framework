import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import AdminLayout from '../components/AdminLayout';
import Badge from '../components/Badge';
import { AlertTriangleIcon } from '../components/Icons';
import { formatDateTime, getErrorMessage } from '../utils/booking';

const ALERT_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unacknowledged', label: 'Unacknowledged' },
  { key: 'escalated', label: 'Escalated' },
  { key: 'acknowledged', label: 'Acknowledged' },
];

export default function AdminAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAlerts = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/alerts');
      setAlerts(res.data?.alerts || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load urgent alerts.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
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
      await loadAlerts();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to acknowledge alert.'));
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
      await loadAlerts();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to dispatch urgent notification.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout
      title="Urgent Alerts &amp; Escalation Monitor"
      subtitle="Acknowledge critical symptom alerts within 5 minutes or re-trigger staff notifications"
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
            onClick={loadAlerts}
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
                      {isEsc && <Badge variant="red">ESCALATED (&gt;5m)</Badge>}
                      <Badge variant={isAck ? 'green' : 'amber'}>
                        {isAck ? 'Acknowledged' : 'Pending Review'}
                      </Badge>
                      <span className="mono-chip">
                        Patient #{alert.patient_id ? alert.patient_id.slice(0, 8) : 'Unknown'}
                      </span>
                    </div>

                    <p className="admin-alert-symptom">
                      &ldquo;{alert.symptom_text || 'No raw symptom text logged.'}&rdquo;
                    </p>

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
                  </div>

                  <div className="admin-alert-actions">
                    {!isAck && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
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
