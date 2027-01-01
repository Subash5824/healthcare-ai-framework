import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import AdminLayout from '../components/AdminLayout';
import Badge from '../components/Badge';
import {
  AlertTriangleIcon,
  CalendarIcon,
  DoctorIcon,
  StethoscopeIcon,
  TimelineIcon,
} from '../components/Icons';
import { formatDateTime, getErrorMessage } from '../utils/booking';

export default function AdminOverview() {
  const { user } = useAuth();
  const [statusData, setStatusData] = useState(null);
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [statusRes, reportsRes] = await Promise.all([
        api.get('/admin/system-status'),
        api.get('/admin/reports'),
      ]);
      setStatusData(statusRes.data);
      setReports(reportsRes.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load admin overview data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const counts = statusData?.counts || {};
  const backendOk = statusData?.backend === 'ok';
  const aiOk = statusData?.ai_service === 'ok';

  return (
    <AdminLayout
      title={`Welcome, ${user?.full_name || 'System Admin'}`}
      subtitle="Live infrastructure health, database counts, and clinical operations summary"
    >
      {error && <div className="alert alert-error">{error}</div>}

      {/* System Status Banner Card */}
      <section className="card admin-section">
        <div className="card-header-row">
          <div>
            <h2>System Health &amp; Service Status</h2>
            <p className="card-sub">
              Last checked:{' '}
              {statusData?.checked_at ? formatDateTime(statusData.checked_at) : loading ? 'Checking...' : '—'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadData}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh Status'}
          </button>
        </div>

        <div className="admin-status-grid">
          <div className="status-service-box">
            <div className="status-service-left">
              <span className={`status-dot ${backendOk ? 'is-ok' : 'is-down'}`} />
              <div>
                <div className="status-service-title">Node Express Backend API</div>
                <div className="status-service-sub">Core REST API, Auth &amp; Supabase Bridge</div>
              </div>
            </div>
            <Badge variant={backendOk ? 'green' : 'red'}>
              {loading && !statusData ? 'CHECKING' : (statusData?.backend || 'down').toUpperCase()}
            </Badge>
          </div>

          <div className="status-service-box">
            <div className="status-service-left">
              <span className={`status-dot ${aiOk ? 'is-ok' : 'is-down'}`} />
              <div>
                <div className="status-service-title">FastAPI AI Inference Engine</div>
                <div className="status-service-sub">NLP Specialty Triage, Rules &amp; Agent Trace</div>
              </div>
            </div>
            <Badge variant={aiOk ? 'green' : 'red'}>
              {loading && !statusData ? 'CHECKING' : (statusData?.ai_service || 'down').toUpperCase()}
            </Badge>
          </div>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="card admin-section">
        <div className="card-header-row">
          <div>
            <h2>Quick Actions</h2>
            <p className="card-sub">Jump directly to high-priority operational consoles</p>
          </div>
        </div>
        <div className="admin-actions-row">
          <Link to="/admin/alerts" className="btn btn-primary">
            <AlertTriangleIcon />
            <span>Open Urgent Alerts</span>
          </Link>
          <Link to="/admin/rules" className="btn btn-outline">
            <StethoscopeIcon />
            <span>Rule Studio</span>
          </Link>
          <Link to="/admin/appointments" className="btn btn-outline">
            <CalendarIcon />
            <span>Appointments Load</span>
          </Link>
          <Link to="/admin/doctors" className="btn btn-outline">
            <DoctorIcon />
            <span>Manage Doctors</span>
          </Link>
          <Link to="/admin/reports" className="btn btn-outline">
            <TimelineIcon />
            <span>System Reports</span>
          </Link>
        </div>
      </section>

      {/* Database Counts Grid */}
      <section className="admin-section">
        <div className="section-heading-row">
          <h2>Platform Entity Counts</h2>
          <span className="text-muted-sm">Live Supabase table totals</span>
        </div>
        <div className="admin-stats-grid">
          <div className="card stat-card">
            <div className="stat-label">Total Users</div>
            <div className="stat-value">{counts.users ?? '—'}</div>
            <div className="stat-sub">Registered platform accounts</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Doctors</div>
            <div className="stat-value">{counts.doctors ?? '—'}</div>
            <div className="stat-sub">Active practitioner profiles</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Patients</div>
            <div className="stat-value">{counts.patients ?? '—'}</div>
            <div className="stat-sub">Registered patient records</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Appointments</div>
            <div className="stat-value">{counts.appointments ?? '—'}</div>
            <div className="stat-sub">Total booked &amp; historical slots</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Urgent Alerts</div>
            <div className="stat-value" style={{ color: 'var(--danger)' }}>
              {counts.urgent_alerts ?? '—'}
            </div>
            <div className="stat-sub">Emergency pattern triggers</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Triage Rules</div>
            <div className="stat-value" style={{ color: 'var(--teal-dark)' }}>
              {counts.rules ?? '—'}
            </div>
            <div className="stat-sub">Configured urgent screening rules</div>
          </div>
        </div>
      </section>

      {/* Report Summary Cards */}
      <section className="admin-section">
        <div className="section-heading-row">
          <h2>Operational Reports Summary</h2>
          <Link to="/admin/reports" className="text-link-sm">
            View Full Report Bars →
          </Link>
        </div>
        <div className="admin-reports-grid">
          <div className="card stat-card">
            <div className="stat-label">Total Urgent Alerts</div>
            <div className="stat-value">{reports?.total_alerts ?? '—'}</div>
            <div className="stat-sub">All recorded urgent incidents</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Acknowledged Alerts</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>
              {reports?.acknowledged_alerts ?? '—'}
            </div>
            <div className="stat-sub">Reviewed by admin staff</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Total Appointments</div>
            <div className="stat-value">{reports?.total_appointments ?? '—'}</div>
            <div className="stat-sub">Scheduled &amp; completed care</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Symptom Logs</div>
            <div className="stat-value">{reports?.total_symptom_logs ?? '—'}</div>
            <div className="stat-sub">Total AI triage submissions</div>
          </div>
          <div className="card stat-card">
            <div className="stat-label">Urgent Symptom Logs</div>
            <div className="stat-value" style={{ color: 'var(--danger)' }}>
              {reports?.urgent_symptom_logs ?? '—'}
            </div>
            <div className="stat-sub">Flagged during intake check</div>
          </div>
        </div>
      </section>
    </AdminLayout>
  );
}
