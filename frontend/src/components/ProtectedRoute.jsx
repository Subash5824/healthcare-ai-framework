import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth';

export default function ProtectedRoute({ role, redirectTo, children }) {
  const { isAuthenticated, user } = useAuth();
  const fallback = redirectTo || (role === 'doctor' ? '/doctor/login' : '/');

  if (!isAuthenticated) {
    return <Navigate to={fallback} replace />;
  }

  if (role && user?.role !== role) {
    return <Navigate to={fallback} replace />;
  }

  return children;
}
