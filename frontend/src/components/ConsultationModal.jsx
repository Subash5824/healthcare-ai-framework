import React, { useState } from 'react';
import api from '../api';
import { getErrorMessage } from '../utils/booking';
import Modal from './Modal';

export default function ConsultationModal({ appointment, onClose, onSaved }) {
  const [notes, setNotes] = useState('');
  const [prescription, setPrescription] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!appointment) return;
    setSaving(true);
    setError('');
    try {
      await api.post('/doctor/consultation', {
        appointment_id: appointment.id,
        notes: notes.trim(),
        prescription: prescription.trim(),
        follow_up: followUp.trim(),
      });
      setNotes('');
      setPrescription('');
      setFollowUp('');
      if (onSaved) await onSaved();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to save consultation'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(appointment)}
      title="Add Consultation & Mark Completed"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        {error && <div className="error-inline">{error}</div>}

        <div className="form-group">
          <label className="form-label" htmlFor="cons-notes">
            Clinical Notes
          </label>
          <textarea
            id="cons-notes"
            className="textarea"
            style={{ minHeight: 90 }}
            placeholder="Observations, vitals, assessment..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="cons-rx">
            Prescription
          </label>
          <textarea
            id="cons-rx"
            className="textarea"
            style={{ minHeight: 80 }}
            placeholder="Medications, dosage, instructions..."
            value={prescription}
            onChange={(e) => setPrescription(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="cons-followup">
            Follow-up Instructions
          </label>
          <input
            id="cons-followup"
            type="text"
            className="input"
            placeholder="e.g. Follow up in 2 weeks"
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
          />
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
          {saving ? 'Saving Consultation...' : 'Save Consultation & Complete Visit'}
        </button>
      </form>
    </Modal>
  );
}
