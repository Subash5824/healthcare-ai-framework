import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import Badge from '../components/Badge';
import PasswordInput from '../components/PasswordInput';
import {
  AlertTriangleIcon,
  BellIcon,
  BrandLogo,
  DoctorIcon,
  DownloadIcon,
  StethoscopeIcon,
} from '../components/Icons';
import { getErrorMessage } from '../utils/booking';

export default function AdminAuth() {
  const { isAuthenticated, user, saveAuth, canInstall, triggerInstall } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated && user?.role === 'admin') {
    return <Navigate to="/admin/overview" replace />;
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', {
        email: email.trim(),
        password,
      });
      if (res.data?.user?.role !== 'admin') {
        setError('Access denied: this portal is restricted to admin accounts.');
        return;
      }
      saveAuth({ token: res.data.token, user: res.data.user, keepSignedIn });
      navigate('/admin/overview', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to sign in'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-topbar" style={{ justifyContent: 'space-between' }}>
        <div className="auth-brand-row" style={{ marginBottom: 0 }}>
          <BrandLogo size={38} />
          <div>
            <div className="auth-brand-name">SymptoCare AI</div>
            <div className="auth-brand-sub">Intelligent Patient Care Platform</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {canInstall && (
            <button type="button" className="btn btn-outline btn-sm" onClick={triggerInstall}>
              <DownloadIcon />
              <span>Install App</span>
            </button>
          )}
          <a href="tel:108" className="btn-emergency">
            <AlertTriangleIcon />
            <span className="emergency-full">Emergency? Call 108</span>
            <span className="emergency-short">108</span>
          </a>
        </div>
      </div>

      <div className="auth-main">
        <div>
          <div style={{ marginBottom: 16 }}>
            <Badge variant="teal">Admin Portal • System Operations &amp; Control</Badge>
          </div>

          <h1 className="auth-hero-title">Platform Oversight &amp; System Governance.</h1>
          <p className="auth-hero-desc">
            Monitor live triage infrastructure, manage practitioner rosters, configure AI triage
            rules, and review escalated alert dispatches.
          </p>

          <div className="doctor-auth-features">
            <div className="auth-feature-card" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
              <div className="auth-feature-icon">
                <StethoscopeIcon />
              </div>
              <div>
                <div className="auth-feature-title">Rule Studio &amp; AI Tuning</div>
                <div className="auth-feature-sub">
                  View and adjust symptom matching rules, emergency patterns, and negation logic.
                </div>
              </div>
            </div>

            <div className="auth-feature-card" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
              <div className="auth-feature-icon">
                <DoctorIcon />
              </div>
              <div>
                <div className="auth-feature-title">Practitioner Verification</div>
                <div className="auth-feature-sub">
                  Manage credentials, specializations, and booking capacity across clinical teams.
                </div>
              </div>
            </div>

            <div className="auth-feature-card" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
              <div className="auth-feature-icon" style={{ background: '#fef2f2', color: '#dc2626' }}>
                <BellIcon />
              </div>
              <div>
                <div className="auth-feature-title">Escalation &amp; System Health</div>
                <div className="auth-feature-sub">
                  Track system status, notification dispatch pipelines, and critical triage acknowledgments.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="auth-card">
            <h2 className="auth-card-title">Admin Sign In</h2>
            <p className="auth-card-sub">
              Enter administrator credentials to access the system control panel.
            </p>

            {error && <div className="error-inline">{error}</div>}

            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label className="form-label" htmlFor="admin-email">
                  Email Address
                </label>
                <input
                  id="admin-email"
                  type="email"
                  className="input"
                  placeholder="admin@symptocare.app"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="admin-password">
                  Password
                </label>
                <PasswordInput
                  id="admin-password"
                  placeholder="Enter administrator password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={keepSignedIn}
                  onChange={(e) => setKeepSignedIn(e.target.checked)}
                />
                <span>Keep me signed in on this device</span>
              </label>

              <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In as Admin →'}
              </button>
            </form>

            <div className="doctor-auth-crosslinks">
              <Link to="/doctor/login" className="auth-link-btn">
                Doctor Login →
              </Link>
              <Link to="/" className="auth-link-btn">
                Patient Portal →
              </Link>
            </div>

            <div style={{ textAlign: 'center', fontSize: 12, color: '#64748b', marginTop: 12 }}>
              Internal admin use only. Unauthorised access attempts are logged.
            </div>
          </div>
        </div>
      </div>

      <footer className="portal-footer">
        This system provides symptom-based guidance and urgent alerts only. It is not a medical
        diagnosis system.
      </footer>
    </div>
  );
}
