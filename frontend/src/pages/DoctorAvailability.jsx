import React, { useEffect, useState } from 'react';
import api from '../api';
import Badge from '../components/Badge';
import DoctorLayout from '../components/DoctorLayout';
import { formatDateTime, getErrorMessage } from '../utils/booking';

function buildTomorrowIso(hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export default function DoctorAvailability() {
  const [slots, setSlots] = useState([]);
  const [dtInput, setDtInput] = useState('');
  const [isoInput, setIsoInput] = useState('');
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
        const arr = res.data?.doctor?.available_slots;
        setSlots(Array.isArray(arr) ? arr : []);
      })
      .catch((err) => {
        if (mounted) setError(getErrorMessage(err, 'Failed to load availability slots'));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const addSlotsUnique = (incoming) => {
    setError('');
    setSuccess('');
    setSlots((prev) => {
      const next = [...prev];
      for (const s of incoming) {
        const d = new Date(s);
        if (Number.isNaN(d.getTime())) continue;
        const iso = d.toISOString().replace(/\.\d{3}Z$/, 'Z');
        if (!next.includes(iso) && !next.includes(s)) {
          next.push(iso);
        }
      }
      return next.sort((a, b) => new Date(a) - new Date(b));
    });
  };

  const handleAddPicker = () => {
    if (!dtInput) return;
    addSlotsUnique([new Date(dtInput).toISOString()]);
    setDtInput('');
  };

  const handleAddIsoList = () => {
    if (!isoInput.trim()) return;
    const parts = isoInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    addSlotsUnique(parts);
    setIsoInput('');
  };

  const removeSlot = (slot) => {
    setSuccess('');
    setSlots((prev) => prev.filter((s) => s !== slot));
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.put('/doctor/availability', { available_slots: slots });
      const saved = res.data?.doctor?.available_slots || slots;
      setSlots(saved);
      setSuccess(`Saved ${saved.length} availability slot(s) for patient booking.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save availability slots'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <DoctorLayout
      title="Availability Management"
      subtitle="Manage consultation slots published to the patient booking portal"
    >
      {error && <div className="error-inline">{error}</div>}
      {success && <div className="success-inline">{success}</div>}

      <div className="overview-top">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Quick Presets */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Quick Slot Presets</h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                  Quick-add standard consultation times for tomorrow:
                </p>
              </div>
              {slots.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm"
                  onClick={() => {
                    setSlots([]);
                    setSuccess('');
                  }}
                >
                  Clear All
                </button>
              )}
            </div>

            <div className="chip-row">
              <button
                type="button"
                className="btn btn-teal-outline btn-sm"
                onClick={() => addSlotsUnique([buildTomorrowIso(10, 0)])}
              >
                + Tomorrow 10:00
              </button>
              <button
                type="button"
                className="btn btn-teal-outline btn-sm"
                onClick={() => addSlotsUnique([buildTomorrowIso(11, 0)])}
              >
                + Tomorrow 11:00
              </button>
              <button
                type="button"
                className="btn btn-teal-outline btn-sm"
                onClick={() => addSlotsUnique([buildTomorrowIso(14, 0)])}
              >
                + Tomorrow 14:00
              </button>
            </div>
          </div>

          {/* Saved Slots */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Saved Availability Slots</h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
                  Active scheduled slots ({slots.length} slots)
                </p>
              </div>
              <Badge variant="green">Live on Patient Booking</Badge>
            </div>

            {loading ? (
              <div style={{ color: '#64748b' }}>Loading slots...</div>
            ) : slots.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>
                No slots configured yet. Add slots using the presets or custom inputs.
              </p>
            ) : (
              <div className="chip-row">
                {slots.map((slot) => (
                  <span key={slot} className="slot-chip">
                    <span>{formatDateTime(slot)}</span>
                    <button
                      type="button"
                      className="slot-chip-remove"
                      aria-label={`Remove ${slot}`}
                      onClick={() => removeSlot(slot)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Add Custom Slot */}
        <div className="card" style={{ height: 'fit-content' }}>
          <h2 className="card-title" style={{ marginBottom: 14 }}>
            Add Custom Slot
          </h2>

          <div className="form-group">
            <label className="form-label" htmlFor="slot-dt-picker">
              Pick Date &amp; Time
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="slot-dt-picker"
                type="datetime-local"
                className="input"
                value={dtInput}
                onChange={(e) => setDtInput(e.target.value)}
              />
              <button type="button" className="btn btn-outline btn-sm" onClick={handleAddPicker}>
                + Add
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="slot-iso-input">
              Or Paste Comma-Separated ISO Timestamps
            </label>
            <textarea
              id="slot-iso-input"
              className="textarea"
              style={{ minHeight: 80 }}
              placeholder="2027-01-05T10:00:00Z, 2027-01-05T11:00:00Z"
              value={isoInput}
              onChange={(e) => setIsoInput(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-teal-outline btn-sm"
              style={{ marginTop: 8 }}
              onClick={handleAddIsoList}
            >
              + Add ISO Timestamps
            </button>
          </div>

          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 14, marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={saving || loading}
              onClick={handleSave}
            >
              {saving ? 'Saving Slots...' : 'Save Availability Slots →'}
            </button>
          </div>
        </div>
      </div>
    </DoctorLayout>
  );
}
