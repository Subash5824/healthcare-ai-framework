import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth';

export default function ProtectedRoute({ role, redirectTo, children }) {
  const { isAuthenticated, user } = useAuth();
  const defaultRedirect =
    role === 'doctor' ? '/doctor/login' : role === 'admin' ? '/admin/login' : '/';
  const fallback = redirectTo || defaultRedirect;

  if (!isAuthenticated) {
    return <Navigate to={fallback} replace />;
  }

  if (role && user?.role !== role) {
    return <Navigate to={fallback} replace />;
  }

  return children;
}
