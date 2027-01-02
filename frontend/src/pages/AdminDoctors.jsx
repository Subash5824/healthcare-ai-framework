import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import AdminLayout from '../components/AdminLayout';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import PasswordInput from '../components/PasswordInput';
import { getErrorMessage } from '../utils/booking';

const INITIAL_CREATE = {
  full_name: '',
  email: '',
  password: '',
  specialization: '',
  contact: '',
};

export default function AdminDoctors() {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    specialization: '',
    contact: '',
    slotsText: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const loadDoctors = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/doctors');
      setDoctors(res.data?.doctors || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load doctors directory.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDoctors();
  }, []);

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return doctors;
    return doctors.filter((doc) => {
      const name = (doc.users?.full_name || '').toLowerCase();
      const email = (doc.users?.email || '').toLowerCase();
      const spec = (doc.specialization || '').toLowerCase();
      const contact = (doc.contact || '').toLowerCase();
      return name.includes(q) || email.includes(q) || spec.includes(q) || contact.includes(q);
    });
  }, [doctors, search]);

  const startEdit = (doc) => {
    setNotice('');
    setError('');
    setEditingId(doc.id);
    setEditForm({
      specialization: doc.specialization || '',
      contact: doc.contact || '',
      slotsText: Array.isArray(doc.available_slots) ? doc.available_slots.join(', ') : '',
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const saveEdit = async (id) => {
    setSavingEdit(true);
    setError('');
    setNotice('');
    try {
      const parsedSlots = editForm.slotsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await api.put(`/admin/doctors/${id}`, {
        specialization: editForm.specialization.trim(),
        contact: editForm.contact.trim(),
        available_slots: parsedSlots,
      });
      setEditingId(null);
      setNotice('Doctor profile and availability updated successfully.');
      await loadDoctors();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update doctor.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateDoctor = async (e) => {
    e.preventDefault();
    setCreateError('');
    setNotice('');
    setCreating(true);
    try {
      await api.post('/admin/doctors', {
        full_name: createForm.full_name.trim(),
        email: createForm.email.trim(),
        password: createForm.password,
        specialization: createForm.specialization.trim(),
        contact: createForm.contact.trim(),
      });
      setCreateOpen(false);
      setCreateForm(INITIAL_CREATE);
      setNotice('New doctor account created and added to roster.');
      await loadDoctors();
    } catch (err) {
      setCreateError(getErrorMessage(err, 'Failed to create doctor account.'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <AdminLayout
      title="Doctor Directory &amp; Management"
      subtitle="Search registered clinicians, update specializations/slots inline, or onboard new doctors"
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <section className="card">
        <div className="toolbar-row">
          <div className="toolbar-search-wrap">
            <input
              type="search"
              className="form-input"
              placeholder="Search by doctor name, email, specialization, or contact..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="toolbar-actions">
            <button type="button" className="btn btn-outline" onClick={loadDoctors} disabled={loading}>
              Refresh
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setCreateError('');
                setCreateForm(INITIAL_CREATE);
                setCreateOpen(true);
              }}
            >
              + Create Doctor
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Doctor</th>
                <th>Email</th>
                <th>Specialization</th>
                <th>Contact</th>
                <th>Slots</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && doctors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    Loading doctors...
                  </td>
                </tr>
              ) : filteredDoctors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    No doctors match your search filter.
                  </td>
                </tr>
              ) : (
                filteredDoctors.map((doc) => {
                  const isEditing = editingId === doc.id;
                  const slots = Array.isArray(doc.available_slots) ? doc.available_slots : [];
                  return (
                    <React.Fragment key={doc.id}>
                      <tr>
                        <td>
                          <div className="table-primary-text">
                            {doc.users?.full_name || 'Unnamed Doctor'}
                          </div>
                          <div className="table-sub-text">ID: {doc.id.slice(0, 8)}</div>
                        </td>
                        <td>{doc.users?.email || '—'}</td>
                        <td>
                          {isEditing ? (
                            <input
                              type="text"
                              className="form-input form-input-compact"
                              value={editForm.specialization}
                              onChange={(e) =>
                                setEditForm((prev) => ({ ...prev, specialization: e.target.value }))
                              }
                              aria-label="Specialization"
                            />
                          ) : (
                            <Badge variant="teal">{doc.specialization || 'General Medicine'}</Badge>
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <input
                              type="text"
                              className="form-input form-input-compact"
                              value={editForm.contact}
                              onChange={(e) =>
                                setEditForm((prev) => ({ ...prev, contact: e.target.value }))
                              }
                              aria-label="Contact"
                            />
                          ) : (
                            doc.contact || '—'
                          )}
                        </td>
                        <td>
                          <Badge variant={slots.length > 0 ? 'blue' : 'neutral'}>
                            {slots.length} slot{slots.length === 1 ? '' : 's'}
                          </Badge>
                        </td>
                        <td>
                          {isEditing ? (
                            <div className="table-action-group">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => saveEdit(doc.id)}
                                disabled={savingEdit}
                              >
                                {savingEdit ? 'Saving...' : 'Save'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={cancelEdit}
                                disabled={savingEdit}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => startEdit(doc)}
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                      {isEditing && (
                        <tr className="table-edit-drawer-row">
                          <td colSpan={6}>
                            <div className="inline-slots-editor">
                              <label className="form-label" htmlFor={`slots-${doc.id}`}>
                                Available Slots (comma-separated ISO timestamps)
                              </label>
                              <input
                                id={`slots-${doc.id}`}
                                type="text"
                                className="form-input"
                                value={editForm.slotsText}
                                onChange={(e) =>
                                  setEditForm((prev) => ({ ...prev, slotsText: e.target.value }))
                                }
                                placeholder="2027-01-05T10:00:00Z, 2027-01-05T11:30:00Z"
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={createOpen}
        title="Create Doctor Account"
        onClose={() => !creating && setCreateOpen(false)}
      >
        <form onSubmit={handleCreateDoctor} className="modal-form-stack">
          {createError && <div className="alert alert-error">{createError}</div>}

          <div className="form-group">
            <label className="form-label" htmlFor="doc-fullname">
              Full Name
            </label>
            <input
              id="doc-fullname"
              type="text"
              className="form-input"
              placeholder="Dr. Anita Rao"
              value={createForm.full_name}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, full_name: e.target.value }))}
              required
            />
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label" htmlFor="doc-email">
                Email Address
              </label>
              <input
                id="doc-email"
                type="email"
                className="form-input"
                placeholder="doctor@hospital.org"
                value={createForm.email}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, email: e.target.value }))}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="doc-password">
                Temporary Password
              </label>
              <PasswordInput
                id="doc-password"
                className="form-input"
                placeholder="Minimum 6 characters"
                value={createForm.password}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, password: e.target.value }))}
                required
                minLength={6}
                autoComplete="new-password"
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-group">
              <label className="form-label" htmlFor="doc-spec">
                Specialization
              </label>
              <input
                id="doc-spec"
                type="text"
                className="form-input"
                placeholder="Cardiology"
                value={createForm.specialization}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, specialization: e.target.value }))
                }
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="doc-contact">
                Contact Number
              </label>
              <input
                id="doc-contact"
                type="text"
                className="form-input"
                placeholder="+919876543210"
                value={createForm.contact}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, contact: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="modal-actions-row">
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? 'Creating...' : 'Create Doctor'}
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
