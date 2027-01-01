import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AdminAlerts from './pages/AdminAlerts';
import AdminAppointmentsLoad from './pages/AdminAppointmentsLoad';
import AdminAuth from './pages/AdminAuth';
import AdminDoctors from './pages/AdminDoctors';
import AdminNotifications from './pages/AdminNotifications';
import AdminOverview from './pages/AdminOverview';
import AdminReports from './pages/AdminReports';
import AdminRuleStudio from './pages/AdminRuleStudio';
import DoctorAlerts from './pages/DoctorAlerts';
import DoctorAppointments from './pages/DoctorAppointments';
import DoctorAuth from './pages/DoctorAuth';
import DoctorAvailability from './pages/DoctorAvailability';
import DoctorOverview from './pages/DoctorOverview';
import DoctorPatientRecords from './pages/DoctorPatientRecords';
import DoctorProfile from './pages/DoctorProfile';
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

      {/* Patient Portal Routes */}
      <Route
        path="/patient"
        element={
          <ProtectedRoute role="patient" redirectTo="/">
            <Navigate to="/patient/overview" replace />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/overview"
        element={
          <ProtectedRoute role="patient" redirectTo="/">
            <PatientOverview />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/symptoms"
        element={
          <ProtectedRoute role="patient" redirectTo="/">
            <PatientSymptoms />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/doctors"
        element={
          <ProtectedRoute role="patient" redirectTo="/">
            <PatientDoctors />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/appointments"
        element={
          <ProtectedRoute role="patient" redirectTo="/">
            <PatientAppointments />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/timeline"
        element={
          <ProtectedRoute role="patient" redirectTo="/">
            <PatientTimeline />
          </ProtectedRoute>
        }
      />
      <Route
        path="/patient/assistant"
        element={
          <ProtectedRoute role="patient" redirectTo="/">
            <PatientAssistant />
          </ProtectedRoute>
        }
      />

      {/* Doctor Portal Routes */}
      <Route path="/doctor/login" element={<DoctorAuth />} />
      <Route
        path="/doctor"
        element={
          <ProtectedRoute role="doctor" redirectTo="/doctor/login">
            <Navigate to="/doctor/overview" replace />
          </ProtectedRoute>
        }
      />
      <Route
        path="/doctor/overview"
        element={
          <ProtectedRoute role="doctor" redirectTo="/doctor/login">
            <DoctorOverview />
          </ProtectedRoute>
        }
      />
      <Route
        path="/doctor/appointments"
        element={
          <ProtectedRoute role="doctor" redirectTo="/doctor/login">
            <DoctorAppointments />
          </ProtectedRoute>
        }
      />
      <Route
        path="/doctor/availability"
        element={
          <ProtectedRoute role="doctor" redirectTo="/doctor/login">
            <DoctorAvailability />
          </ProtectedRoute>
        }
      />
      <Route
        path="/doctor/alerts"
        element={
          <ProtectedRoute role="doctor" redirectTo="/doctor/login">
            <DoctorAlerts />
          </ProtectedRoute>
        }
      />
      <Route
        path="/doctor/patients"
        element={
          <ProtectedRoute role="doctor" redirectTo="/doctor/login">
            <DoctorPatientRecords />
          </ProtectedRoute>
        }
      />
      <Route
        path="/doctor/profile"
        element={
          <ProtectedRoute role="doctor" redirectTo="/doctor/login">
            <DoctorProfile />
          </ProtectedRoute>
        }
      />

      {/* Admin Portal Routes */}
      <Route path="/admin/login" element={<AdminAuth />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute role="admin" redirectTo="/admin/login">
            <Navigate to="/admin/overview" replace />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/overview"
        element={
          <ProtectedRoute role="admin" redirectTo="/admin/login">
            <AdminOverview />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/doctors"
        element={
          <ProtectedRoute role="admin" redirectTo="/admin/login">
            <AdminDoctors />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/appointments"
        element={
          <ProtectedRoute role="admin" redirectTo="/admin/login">
            <AdminAppointmentsLoad />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/alerts"
        element={
          <ProtectedRoute role="admin" redirectTo="/admin/login">
            <AdminAlerts />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/rules"
        element={
          <ProtectedRoute role="admin" redirectTo="/admin/login">
            <AdminRuleStudio />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/reports"
        element={
          <ProtectedRoute role="admin" redirectTo="/admin/login">
            <AdminReports />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/notifications"
        element={
          <ProtectedRoute role="admin" redirectTo="/admin/login">
            <AdminNotifications />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
