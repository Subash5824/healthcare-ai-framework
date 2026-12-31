import React, { useEffect, useMemo, useState } from 'react';
import api from '../api';
import Badge from '../components/Badge';
import DoctorLayout from '../components/DoctorLayout';
import { PatientRecordDetail } from '../components/PatientRecordModal';
import { formatDateTime, getErrorMessage } from '../utils/booking';

export default function DoctorPatientRecords() {
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [record, setRecord] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    let mounted = true;
    api
      .get('/doctor/patients')
      .then((res) => {
        if (!mounted) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setPatients(list);
        if (list.length > 0) {
          setSelectedId(list[0].patient_id);
        }
      })
      .catch((err) => {
        if (mounted) setError(getErrorMessage(err, 'Failed to load patient roster'));
      })
      .finally(() => {
        if (mounted) setLoadingList(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let mounted = true;
    setLoadingDetail(true);
    setDetailError('');
    api
      .get(`/doctor/patient/${selectedId}`)
      .then((res) => {
        if (mounted) setRecord(res.data);
      })
      .catch((err) => {
        if (mounted) setDetailError(getErrorMessage(err, 'Failed to load patient record'));
      })
      .finally(() => {
        if (mounted) setLoadingDetail(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        (p.full_name || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q)
    );
  }, [patients, search]);

  return (
    <DoctorLayout
      title="Patient Records"
      subtitle="Access medical history, timelines, consultations, and urgent alerts for your patients"
    >
      {error && <div className="error-inline">{error}</div>}

      {loadingList ? (
        <div className="card">Loading patient roster...</div>
      ) : patients.length === 0 ? (
        <div className="card" style={{ color: '#64748b' }}>
          No patients have booked appointments with you yet.
        </div>
      ) : (
        <div className="records-split">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 12 }}>
              Patient Roster ({filtered.length})
            </h2>
            <input
              type="search"
              className="input"
              style={{ marginBottom: 14 }}
              placeholder="Search by name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {filtered.length === 0 ? (
              <div style={{ fontSize: 13.5, color: '#64748b' }}>No matching patients found.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filtered.map((p) => {
                  const isActive = p.patient_id === selectedId;
                  return (
                    <button
                      key={p.patient_id}
                      type="button"
                      className={`roster-item ${isActive ? 'is-active' : ''}`}
                      onClick={() => setSelectedId(p.patient_id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 14.5 }}>
                          {p.full_name || 'Patient'}
                        </strong>
                        <Badge variant="teal">{p.appointment_count} visit(s)</Badge>
                      </div>
                      <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>{p.email}</div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                        Last slot: {formatDateTime(p.last_slot_time)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card">
            <PatientRecordDetail
              record={record}
              loading={loadingDetail}
              error={detailError}
            />
          </div>
        </div>
      )}
    </DoctorLayout>
  );
}
