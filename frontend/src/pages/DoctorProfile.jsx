import React, { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';
import Badge from '../components/Badge';
import DoctorLayout from '../components/DoctorLayout';
import { getErrorMessage, getTokenCode } from '../utils/booking';

const SPECIALTIES = [
  'Cardiology',
  'Dermatology',
  'Endocrinology',
  'ENT',
  'Gastroenterology',
  'General Medicine',
  'General Surgery',
  'Neurology',
  'Orthopedics',
  'Pulmonology',
  'Urology',
];

export default function DoctorProfile() {
  const { updateUser } = useAuth();
  const [doctor, setDoctor] = useState(null);
  const [fullName, setFullName] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let mounted = true;
    api
      .get('/doctor/profile')
      .then((res) => {
        if (!mounted) return;
        const d = res.data?.doctor || null;
        setDoctor(d);
        setFullName(d?.users?.full_name || '');
        setSpecialization(d?.specialization || '');
        setContact(d?.contact || '');
      })
      .catch((err) => {
        if (mounted) setError(getErrorMessage(err, 'Failed to load doctor profile'));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.put('/doctor/profile', {
        full_name: fullName.trim(),
        specialization: specialization.trim(),
        contact: contact.trim(),
      });
      const updated = res.data?.doctor;
      setDoctor(updated);
      setFullName(updated?.users?.full_name || fullName.trim());
      setSpecialization(updated?.specialization || specialization.trim());
      setContact(updated?.contact || contact.trim());
      updateUser({ full_name: updated?.users?.full_name || fullName.trim() });
      setSuccess('Doctor profile updated successfully.');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to update doctor profile'));
    } finally {
      setSaving(false);
    }
  };

  const slotsCount = Array.isArray(doctor?.available_slots)
    ? doctor.available_slots.length
    : 0;

  return (
    <DoctorLayout
      title="Doctor Profile"
      subtitle="Manage your practitioner credentials, specialization, and contact details"
    >
      {error && <div className="error-inline">{error}</div>}
      {success && <div className="success-inline">{success}</div>}

      {loading ? (
        <div className="card">Loading doctor profile...</div>
      ) : (
        <div className="records-split">
          {/* Left Identity Summary */}
          <div className="card" style={{ textAlign: 'center' }}>
            <div className="doctor-avatar-lg">
              {(fullName || 'D').replace(/^Dr\.?\s+/i, '').charAt(0).toUpperCase()}
            </div>
            <h2 style={{ margin: '12px 0 4px', fontSize: 19, color: '#132238' }}>
              {fullName || 'Doctor'}
            </h2>
            <div style={{ fontSize: 13.5, color: '#64748b', marginBottom: 10 }}>
              {specialization || 'Specialist'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              <Badge variant="teal">Doctor</Badge>
              <Badge variant="neutral">ID: {getTokenCode(doctor?.id)}</Badge>
            </div>
            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14, fontSize: 13.5, color: '#334155', textAlign: 'left', lineHeight: 1.8 }}>
              <div>
                <strong>Email:</strong> {doctor?.users?.email || '—'}
              </div>
              <div>
                <strong>Published Slots:</strong> {slotsCount} slot(s)
              </div>
            </div>
          </div>

          {/* Right Edit Form */}
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 16 }}>
              Edit Professional Details
            </h2>

            <form onSubmit={handleSave}>
              <div className="form-row-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="dp-name">
                    Full Name
                  </label>
                  <input
                    id="dp-name"
                    type="text"
                    className="input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="dp-spec">
                    Specialization
                  </label>
                  <input
                    id="dp-spec"
                    type="text"
                    list="specialty-options"
                    className="input"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    required
                  />
                  <datalist id="specialty-options">
                    {SPECIALTIES.map((sp) => (
                      <option key={sp} value={sp} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="dp-contact">
                    Contact Number
                  </label>
                  <input
                    id="dp-contact"
                    type="text"
                    className="input"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="dp-email">
                    Email Address (Read-only)
                  </label>
                  <input
                    id="dp-email"
                    type="text"
                    className="input"
                    value={doctor?.users?.email || ''}
                    disabled
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label className="form-label" htmlFor="dp-id">
                    Doctor ID (Read-only)
                  </label>
                  <input
                    id="dp-id"
                    type="text"
                    className="input"
                    value={getTokenCode(doctor?.id)}
                    disabled
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="dp-slots">
                    Active Available Slots (Read-only)
                  </label>
                  <input
                    id="dp-slots"
                    type="text"
                    className="input"
                    value={`${slotsCount} slot(s) active`}
                    disabled
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </DoctorLayout>
  );
}
