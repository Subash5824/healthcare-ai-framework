import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import PatientAppointments from './pages/PatientAppointments';
import PatientAssistant from './pages/PatientAssistant';
import PatientAuth from './pages/PatientAuth';
import PatientDoctors from './pages/PatientDoctors';
import PatientOverview from './pages/PatientOverview';
import PatientSymptoms from './pages/PatientSymptoms';
import PatientTimeline from './pages/PatientTimeline';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PatientAuth />} />

      <Route
        path="/patient"
        element={
          <ProtectedRoute role="patient">
            <Navigate to="/patient/overview" replace />
          </ProtectedRoute>
        }
      />

      <Route
        path="/patient/overview"
        element={
          <ProtectedRoute role="patient">
            <PatientOverview />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/symptoms"
        element={
          <ProtectedRoute role="patient">
            <PatientSymptoms />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/doctors"
        element={
          <ProtectedRoute role="patient">
            <PatientDoctors />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/appointments"
        element={
          <ProtectedRoute role="patient">
            <PatientAppointments />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/timeline"
        element={
          <ProtectedRoute role="patient">
            <PatientTimeline />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/assistant"
        element={
          <ProtectedRoute role="patient">
            <PatientAssistant />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
