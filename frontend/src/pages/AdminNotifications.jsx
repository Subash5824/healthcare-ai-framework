import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import AdminLayout from '../components/AdminLayout';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import { formatDateTime, getErrorMessage } from '../utils/booking';

const STATUS_BADGE = {
  sent: 'green',
  failed: 'red',
  skipped: 'amber',
  pending: 'neutral',
};

const CHANNEL_BADGE = {
  email: 'blue',
  sms: 'teal',
  dashboard: 'neutral',
};

export default function AdminNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [channelFilter, setChannelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedNotification, setSelectedNotification] = useState(null);

  const loadNotifications = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/notifications');
      setNotifications(res.data?.notifications || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load notification dispatch logs.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const filtered = useMemo(() => {
    return notifications.filter((item) => {
      if (channelFilter !== 'all' && item.channel !== channelFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });
  }, [notifications, channelFilter, statusFilter]);

  const truncateBody = (text) => {
    if (!text) return '—';
    return text.length > 70 ? `${text.slice(0, 70)}...` : text;
  };

  return (
    <AdminLayout
      title="Notification Dispatch Logs"
      subtitle="Audit outbound email, SMS, and dashboard alert deliveries"
    >
      {error && <div className="alert alert-error">{error}</div>}

      <section className="card">
        <div className="toolbar-row">
          <div className="notif-filter-group">
            <select
              className="form-input form-input-compact"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="Filter by channel"
            >
              <option value="all">All Channels</option>
              <option value="email">Email</option>
              <option value="sms">SMS</option>
              <option value="dashboard">Dashboard</option>
            </select>

            <select
              className="form-input form-input-compact"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="all">All Statuses</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
              <option value="skipped">Skipped</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadNotifications}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Channel</th>
                <th>Subject</th>
                <th>Body</th>
                <th>Status</th>
                <th>Sent At</th>
                <th>Created At</th>
              </tr>
            </thead>
            <tbody>
              {loading && notifications.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    Loading notification logs...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    No notification logs match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Badge variant={CHANNEL_BADGE[item.channel] || 'neutral'}>
                        {item.channel || 'email'}
                      </Badge>
                    </td>
                    <td>
                      <span className="table-primary-text">{item.subject || 'Notification'}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="table-body-preview-btn"
                        onClick={() => setSelectedNotification(item)}
                        title="Click to read full message"
                      >
                        {truncateBody(item.body)}
                      </button>
                    </td>
                    <td>
                      <Badge variant={STATUS_BADGE[item.status] || 'neutral'}>
                        {item.status || 'pending'}
                      </Badge>
                    </td>
                    <td>{item.sent_at ? formatDateTime(item.sent_at) : '—'}</td>
                    <td>{formatDateTime(item.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={Boolean(selectedNotification)}
        title={selectedNotification?.subject || 'Notification Payload'}
        onClose={() => setSelectedNotification(null)}
      >
        {selectedNotification && (
          <div className="modal-form-stack">
            <div className="admin-alert-badges">
              <Badge variant={CHANNEL_BADGE[selectedNotification.channel] || 'neutral'}>
                {selectedNotification.channel}
              </Badge>
              <Badge variant={STATUS_BADGE[selectedNotification.status] || 'neutral'}>
                {selectedNotification.status}
              </Badge>
            </div>
            <p className="text-muted-sm">
              Created: {formatDateTime(selectedNotification.created_at)}
              {selectedNotification.sent_at
                ? ` • Sent: ${formatDateTime(selectedNotification.sent_at)}`
                : ''}
            </p>
            <div className="notif-full-body">{selectedNotification.body || 'No message body.'}</div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
