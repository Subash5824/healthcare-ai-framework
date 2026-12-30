import React, { useEffect, useState } from 'react';
import api from '../api';
import { useAuth } from '../auth';
import Badge from '../components/Badge';
import { DoctorIcon, PrintIcon } from '../components/Icons';
import PatientLayout from '../components/PatientLayout';
import Stepper from '../components/Stepper';
import {
  buildWhatsAppShareUrl,
  downloadBookingIcs,
  formatDateTime,
  formatSlotShort,
  getErrorMessage,
  getTokenCode,
} from '../utils/booking';

const SPECIALTIES = [
  'All Specialties',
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

export default function PatientDoctors() {
  const { user } = useAuth();
  const [specialty, setSpecialty] = useState(
    () => sessionStorage.getItem('matched_specialty') || 'All Specialties'
  );
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSlots, setSelectedSlots] = useState({});
  const [bookingDoctorId, setBookingDoctorId] = useState(null);
  const [bookedReceipt, setBookedReceipt] = useState(null);

  useEffect(() => {
    let mounted = true;
    async function loadDoctors() {
      setLoading(true);
      setError('');
      try {
        const params =
          specialty && specialty !== 'All Specialties' ? { specialization: specialty } : {};
        const res = await api.get('/patient/doctors', { params });
        if (mounted) {
          setDoctors(res.data?.doctors || []);
        }
      } catch (err) {
        if (mounted) setError(getErrorMessage(err, 'Failed to load doctors'));
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadDoctors();
    return () => {
      mounted = false;
    };
  }, [specialty]);

  const handleSelectSlot = (doctorId, slot) => {
    setSelectedSlots((prev) => ({ ...prev, [doctorId]: slot }));
    setError('');
  };

  const handleBook = async (doctor) => {
    const slot_time = selectedSlots[doctor.id];
    if (!slot_time) {
      setError('Please select a slot before confirming.');
      return;
    }

    setBookingDoctorId(doctor.id);
    setError('');
    try {
      const res = await api.post('/appointment/book', {
        doctor_id: doctor.id,
        slot_time,
      });
      setBookedReceipt({
        appointment: res.data.appointment,
        doctorName: doctor.users?.full_name || 'Doctor',
        specialization: doctor.specialization,
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to book slot'));
    } finally {
      setBookingDoctorId(null);
    }
  };

  return (
    <PatientLayout
      title="Find Doctors & Book"
      subtitle={`Recommended specialty: ${specialty}`}
    >
      <div className="no-print">
        <Stepper activeStep={3} />

        <div className="card" style={{ marginBottom: 18, padding: '14px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600 }}>Matched Specialty:</span>
              <Badge variant="teal">{specialty}</Badge>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label htmlFor="spec-filter" style={{ fontSize: 13, color: '#64748b' }}>
                Filter:
              </label>
              <select
                id="spec-filter"
                className="select"
                style={{ width: 'auto' }}
                value={specialty}
                onChange={(e) => {
                  const val = e.target.value;
                  setSpecialty(val);
                  if (val === 'All Specialties') {
                    sessionStorage.removeItem('matched_specialty');
                  } else {
                    sessionStorage.setItem('matched_specialty', val);
                  }
                }}
              >
                {SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {error && <div className="error-inline">{error}</div>}

        {loading ? (
          <div className="card">Loading matching doctors...</div>
        ) : doctors.length === 0 ? (
          <div className="card">
            <p style={{ margin: '0 0 12px', color: '#64748b' }}>
              No doctors found under <strong>{specialty}</strong>.
            </p>
            <button
              type="button"
              className="btn btn-teal-outline btn-sm"
              onClick={() => setSpecialty('All Specialties')}
            >
              Show All Available Doctors
            </button>
          </div>
        ) : (
          <div className="grid-3">
            {doctors.map((doc) => {
              const slots = Array.isArray(doc.available_slots)
                ? doc.available_slots.slice(0, 3)
                : [];
              const selectedSlot = selectedSlots[doc.id] || '';
              return (
                <div key={doc.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: '50%',
                          background: '#f1f5f9',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#64748b',
                        }}
                      >
                        <DoctorIcon />
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 16 }}>
                          {doc.users?.full_name || 'Doctor'}
                        </div>
                        <div style={{ fontSize: 13, color: '#64748b' }}>{doc.specialization}</div>
                      </div>
                    </div>

                    <div style={{ fontSize: 13, color: '#475569', marginBottom: 12 }}>
                      {doc.contact || 'Contact available at desk'}
                    </div>

                    <div style={{ fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                      Next Available Slots
                    </div>

                    {slots.length > 0 ? (
                      <div className="slot-list">
                        {slots.map((slot) => {
                          const isSelected = selectedSlot === slot;
                          return (
                            <button
                              key={slot}
                              type="button"
                              className={`slot-btn ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => handleSelectSlot(doc.id, slot)}
                            >
                              <span>{formatSlotShort(slot)}</span>
                              {isSelected && <span>✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="form-group" style={{ marginTop: 10 }}>
                        <input
                          type="datetime-local"
                          className="input"
                          onChange={(e) => {
                            if (e.target.value) {
                              handleSelectSlot(doc.id, new Date(e.target.value).toISOString());
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className={`btn btn-block ${selectedSlot ? 'btn-primary' : 'btn-teal-outline'}`}
                    disabled={bookingDoctorId === doc.id}
                    onClick={() => handleBook(doc)}
                  >
                    {bookingDoctorId === doc.id
                      ? 'Booking...'
                      : selectedSlot
                      ? 'Confirm & Book →'
                      : 'Select Slot & Book'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {bookedReceipt && (
        <div className="booking-slip">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
            <div>
              <Badge variant="green">Booking Slip Preview</Badge>
              <div style={{ fontSize: 16, fontWeight: 700, marginTop: 8 }}>
                {bookedReceipt.doctorName} • {bookedReceipt.specialization} •{' '}
                {formatDateTime(bookedReceipt.appointment.slot_time)}
              </div>
              <div style={{ fontSize: 13.5, color: '#475569', marginTop: 4 }}>
                Patient: <strong>{user?.full_name || user?.email}</strong> • Token:{' '}
                <strong>{getTokenCode(bookedReceipt.appointment.id)}</strong> • Status:{' '}
                <strong>{bookedReceipt.appointment.status}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} className="no-print">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => window.print()}
              >
                <PrintIcon />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  downloadBookingIcs({
                    appointment: bookedReceipt.appointment,
                    doctorName: bookedReceipt.doctorName,
                    specialization: bookedReceipt.specialization,
                    patientName: user?.full_name || user?.email,
                  })
                }
              >
                Add to Calendar (.ics)
              </button>
              <a
                href={buildWhatsAppShareUrl({
                  appointment: bookedReceipt.appointment,
                  doctorName: bookedReceipt.doctorName,
                  specialization: bookedReceipt.specialization,
                  patientName: user?.full_name || user?.email,
                })}
                target="_blank"
                rel="noreferrer"
                className="btn btn-outline btn-sm"
              >
                Share via WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </PatientLayout>
  );
}
