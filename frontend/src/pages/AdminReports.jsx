import React, { useEffect, useState } from 'react';
import api from '../api';
import AdminLayout from '../components/AdminLayout';
import Badge from '../components/Badge';
import { formatDateTime, getErrorMessage } from '../utils/booking';

export default function AdminReports() {
  const [reports, setReports] = useState(null);
  const [systemStatus, setSystemStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = async () => {
    setLoading(true);
    setError('');
    try {
      const [repRes, statusRes] = await Promise.all([
        api.get('/admin/reports'),
        api.get('/admin/system-status'),
      ]);
      setReports(repRes.data);
      setSystemStatus(statusRes.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load clinical analytics reports.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const totalAlerts = reports?.total_alerts || 0;
  const ackedAlerts = reports?.acknowledged_alerts || 0;
  const totalSymptoms = reports?.total_symptom_logs || 0;
  const urgentSymptoms = reports?.urgent_symptom_logs || 0;
  const totalAppointments = reports?.total_appointments || 0;

  const ackPct = totalAlerts > 0 ? Math.round((ackedAlerts / totalAlerts) * 100) : 0;
  const urgentSharePct = totalSymptoms > 0 ? Math.round((urgentSymptoms / totalSymptoms) * 100) : 0;
  const nonUrgentSymptoms = Math.max(0, totalSymptoms - urgentSymptoms);
  const maxVolume = Math.max(
    1,
    totalAlerts,
    totalAppointments,
    totalSymptoms,
    urgentSymptoms
  );

  const volumeBars = [
    { label: 'Total Symptom Logs', value: totalSymptoms, color: '#0f766e' },
    { label: 'Total Appointments', value: totalAppointments, color: '#2563eb' },
    { label: 'Urgent Alerts', value: totalAlerts, color: '#dc2626' },
    { label: 'Acknowledged Alerts', value: ackedAlerts, color: '#16a34a' },
    { label: 'Urgent Symptom Logs', value: urgentSymptoms, color: '#d97706' },
  ];

  return (
    <AdminLayout
      title="Analytics &amp; Operational Reports"
      subtitle="Live hospital triage throughput, acknowledgment ratios, and platform workload metrics"
    >
      {error && <div className="alert alert-error">{error}</div>}

      <div className="toolbar-row admin-section" style={{ marginBottom: 16 }}>
        <span className="text-muted-sm">
          Computed live from Supabase operational tables
        </span>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={loadReports}
          disabled={loading}
        >
          {loading ? 'Refreshing...' : 'Refresh Reports'}
        </button>
      </div>

      {/* 5 Metric Cards */}
      <div className="admin-reports-grid admin-section">
        <div className="card stat-card">
          <div className="stat-label">Total Alerts</div>
          <div className="stat-value">{reports?.total_alerts ?? '—'}</div>
          <div className="stat-sub">Emergency triggers created</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Acknowledged Alerts</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>
            {reports?.acknowledged_alerts ?? '—'}
          </div>
          <div className="stat-sub">{ackPct}% acknowledgment rate</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Total Appointments</div>
          <div className="stat-value">{reports?.total_appointments ?? '—'}</div>
          <div className="stat-sub">Booked across all doctors</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Total Symptom Logs</div>
          <div className="stat-value">{reports?.total_symptom_logs ?? '—'}</div>
          <div className="stat-sub">{nonUrgentSymptoms} routine checks</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Urgent Symptom Logs</div>
          <div className="stat-value" style={{ color: 'var(--danger)' }}>
            {reports?.urgent_symptom_logs ?? '—'}
          </div>
          <div className="stat-sub">{urgentSharePct}% of total triage logs</div>
        </div>
      </div>

      <div className="grid-2 admin-section">
        {/* CSS Progress Bars Breakdown */}
        <section className="card">
          <h2>Key Ratio Indicators</h2>
          <p className="card-sub">Alert response coverage and emergency intake percentage</p>

          <div className="report-ratio-stack">
            <div className="report-bar-item">
              <div className="report-bar-head">
                <span>Alert Acknowledgment Coverage</span>
                <strong>
                  {ackedAlerts} / {totalAlerts} ({ackPct}%)
                </strong>
              </div>
              <div className="report-bar-track">
                <div
                  className="report-bar-fill"
                  style={{ width: `${ackPct}%`, background: '#16a34a' }}
                />
              </div>
            </div>

            <div className="report-bar-item">
              <div className="report-bar-head">
                <span>Urgent Triage Share</span>
                <strong>
                  {urgentSymptoms} / {totalSymptoms} ({urgentSharePct}%)
                </strong>
              </div>
              <div className="report-bar-track">
                <div
                  className="report-bar-fill"
                  style={{ width: `${urgentSharePct}%`, background: '#dc2626' }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Mini System Status Card */}
        <section className="card">
          <h2>Mini System Status</h2>
          <p className="card-sub">
            Checked:{' '}
            {systemStatus?.checked_at ? formatDateTime(systemStatus.checked_at) : '—'}
          </p>
          <div className="mini-status-list">
            <div className="mini-status-row">
              <span>Node Backend API</span>
              <Badge variant={systemStatus?.backend === 'ok' ? 'green' : 'red'}>
                {(systemStatus?.backend || 'checking').toUpperCase()}
              </Badge>
            </div>
            <div className="mini-status-row">
              <span>FastAPI AI Service</span>
              <Badge variant={systemStatus?.ai_service === 'ok' ? 'green' : 'red'}>
                {(systemStatus?.ai_service || 'checking').toUpperCase()}
              </Badge>
            </div>
            <div className="mini-status-row">
              <span>Active Database Tables Tracked</span>
              <Badge variant="teal">6 entities</Badge>
            </div>
          </div>
        </section>
      </div>

      {/* Relative Volume Chart */}
      <section className="card">
        <h2>Activity Volume Comparison</h2>
        <p className="card-sub">Relative distribution across logged platform events</p>
        <div className="report-ratio-stack">
          {volumeBars.map((item) => {
            const widthPct = reports ? Math.round((item.value / maxVolume) * 100) : 0;
            return (
              <div key={item.label} className="report-bar-item">
                <div className="report-bar-head">
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>
                <div className="report-bar-track">
                  <div
                    className="report-bar-fill"
                    style={{ width: `${widthPct}%`, background: item.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </AdminLayout>
  );
}
