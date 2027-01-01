import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import AdminLayout from '../components/AdminLayout';
import Badge from '../components/Badge';
import { formatDateTime, getErrorMessage, getTokenCode } from '../utils/booking';

const STATUS_BADGE = {
  booked: 'blue',
  completed: 'green',
  cancelled: 'red',
  rescheduled: 'amber',
};

const FILTERS = ['all', 'booked', 'completed', 'cancelled', 'rescheduled'];

export default function AdminAppointmentsLoad() {
  const [summary, setSummary] = useState({
    total: 0,
    booked: 0,
    completed: 0,
    cancelled: 0,
    rescheduled: 0,
  });
  const [appointments, setAppointments] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAppointments = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/appointments');
      if (res.data?.summary) {
        setSummary(res.data.summary);
      }
      setAppointments(res.data?.appointments || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch hospital appointments load.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAppointments();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments.filter((appt) => {
      if (statusFilter !== 'all' && appt.status !== statusFilter) return false;
      if (!q) return true;
      const patientName = (appt.patients?.users?.full_name || appt.patient_name || '').toLowerCase();
      const patientEmail = (appt.patients?.users?.email || '').toLowerCase();
      const doctorName = (appt.doctors?.users?.full_name || appt.doctor_name || '').toLowerCase();
      const spec = (appt.doctors?.specialization || '').toLowerCase();
      return (
        patientName.includes(q) ||
        patientEmail.includes(q) ||
        doctorName.includes(q) ||
        spec.includes(q)
      );
    });
  }, [appointments, statusFilter, search]);

  return (
    <AdminLayout
      title="Appointments Load &amp; Queue"
      subtitle="Hospital-wide booking utilization across departments and slot statuses"
    >
      {error && <div className="alert alert-error">{error}</div>}

      {/* 5 Summary Cards */}
      <div className="admin-reports-grid admin-section">
        <div className="card stat-card">
          <div className="stat-label">Total Appointments</div>
          <div className="stat-value">{summary.total}</div>
          <div className="stat-sub">All recorded bookings</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Booked</div>
          <div className="stat-value" style={{ color: '#1d4ed8' }}>
            {summary.booked}
          </div>
          <div className="stat-sub">Active scheduled visits</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Completed</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>
            {summary.completed}
          </div>
          <div className="stat-sub">Consultations finished</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Cancelled</div>
          <div className="stat-value" style={{ color: 'var(--danger)' }}>
            {summary.cancelled}
          </div>
          <div className="stat-sub">Cancelled slots</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Rescheduled</div>
          <div className="stat-value" style={{ color: '#b45309' }}>
            {summary.rescheduled}
          </div>
          <div className="stat-sub">Moved slot bookings</div>
        </div>
      </div>

      {/* Filters & Table */}
      <section className="card">
        <div className="toolbar-row">
          <div className="filter-pills">
            {FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-pill ${statusFilter === st ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st.charAt(0).toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>

          <div className="toolbar-actions">
            <input
              type="search"
              className="form-input form-input-search-sm"
              placeholder="Filter patient or doctor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={loadAppointments}
              disabled={loading}
            >
              {loading ? 'Loading...' : 'Refresh'}
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Token</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Department</th>
                <th>Slot Time</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && appointments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    Loading appointments...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    No appointments found for the selected status filter.
                  </td>
                </tr>
              ) : (
                filtered.map((appt) => {
                  const patientName =
                    appt.patients?.users?.full_name || appt.patient_name || 'Patient';
                  const patientEmail = appt.patients?.users?.email || '';
                  const doctorName =
                    appt.doctors?.users?.full_name || appt.doctor_name || 'Doctor';
                  const specialty = appt.doctors?.specialization || '—';

                  return (
                    <tr key={appt.id}>
                      <td>
                        <span className="mono-chip">#{getTokenCode(appt.id)}</span>
                      </td>
                      <td>
                        <div className="table-primary-text">{patientName}</div>
                        {patientEmail && <div className="table-sub-text">{patientEmail}</div>}
                      </td>
                      <td>
                        <div className="table-primary-text">{doctorName}</div>
                      </td>
                      <td>
                        <Badge variant="teal">{specialty}</Badge>
                      </td>
                      <td>{formatDateTime(appt.slot_time)}</td>
                      <td>
                        <Badge variant={STATUS_BADGE[appt.status] || 'neutral'}>
                          {appt.status}
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AdminLayout>
  );
}
