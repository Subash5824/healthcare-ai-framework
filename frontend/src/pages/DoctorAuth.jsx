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
  CalendarIcon,
  DownloadIcon,
  TimelineIcon,
} from '../components/Icons';
import { getErrorMessage } from '../utils/booking';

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

export default function DoctorAuth() {
  const { isAuthenticated, user, saveAuth, canInstall, triggerInstall } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);

  // Registration state
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [specialization, setSpecialization] = useState('Cardiology');
  const [contact, setContact] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  if (isAuthenticated && user?.role === 'doctor') {
    return <Navigate to="/doctor/overview" replace />;
  }

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setError('');
    setNotice('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', {
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (res.data?.user?.role !== 'doctor') {
        setError('Access denied: this portal is restricted to doctor accounts.');
        return;
      }
      saveAuth({ token: res.data.token, user: res.data.user, keepSignedIn });
      navigate('/doctor/overview', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to sign in'));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!acceptedTerms) {
      setError('Please accept the Terms and Practitioner Verification Policy.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/register', {
        email: regEmail.trim(),
        password: regPassword,
        full_name: fullName.trim(),
        role: 'doctor',
        specialization,
        contact: contact.trim() || undefined,
      });

      if (res.data?.token) {
        saveAuth({
          token: res.data.token,
          user: {
            id: res.data.user_id,
            email: regEmail.trim().toLowerCase(),
            full_name: fullName.trim(),
            role: 'doctor',
          },
          keepSignedIn: true,
        });
        navigate('/doctor/overview', { replace: true });
      } else {
        setTab('login');
        setLoginEmail(regEmail.trim());
        setNotice('Doctor account created. Please sign in with your email and password.');
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Doctor registration failed'));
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
            <Badge variant="teal">Doctor Portal • For Verified Medical Practitioners</Badge>
          </div>

          <h1 className="auth-hero-title">Dedicated Care, Powered by AI Triage.</h1>
          <p className="auth-hero-desc">
            Access your clinical queue, manage appointments, update availability, and review patient
            health timelines in one unified dashboard.
          </p>

          <div className="doctor-auth-features">
            <div className="auth-feature-card" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
              <div className="auth-feature-icon">
                <CalendarIcon />
              </div>
              <div>
                <div className="auth-feature-title">Smart Scheduling</div>
                <div className="auth-feature-sub">
                  Manage your slots, consultations, and patient history with zero friction.
                </div>
              </div>
            </div>

            <div className="auth-feature-card" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
              <div className="auth-feature-icon" style={{ background: '#fef2f2', color: '#dc2626' }}>
                <BellIcon />
              </div>
              <div>
                <div className="auth-feature-title">Live Triage & Urgent Alerts</div>
                <div className="auth-feature-sub">
                  Get instant notifications for high-urgency cases matched by the AI triage engine.
                </div>
              </div>
            </div>

            <div className="auth-feature-card" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
              <div className="auth-feature-icon">
                <TimelineIcon />
              </div>
              <div>
                <div className="auth-feature-title">Complete Health Timelines</div>
                <div className="auth-feature-sub">
                  View comprehensive patient records, past consultations, and symptom trends before visits.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="auth-card">
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'login'}
                className={`auth-tab ${tab === 'login' ? 'is-active' : ''}`}
                onClick={() => switchTab('login')}
              >
                Doctor Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'register'}
                className={`auth-tab ${tab === 'register' ? 'is-active' : ''}`}
                onClick={() => switchTab('register')}
              >
                Doctor Registration
              </button>
            </div>

            {error && <div className="error-inline">{error}</div>}
            {notice && <div className="success-inline">{notice}</div>}

            {tab === 'login' ? (
              <form onSubmit={handleLogin}>
                <h2 className="auth-card-title">Doctor Sign In</h2>
                <p className="auth-card-sub">
                  Enter your practitioner credentials to access your clinic portal.
                </p>

                <div className="form-group">
                  <label className="form-label" htmlFor="doc-login-email">
                    Email Address
                  </label>
                  <input
                    id="doc-login-email"
                    type="email"
                    className="input"
                    placeholder="doctor@symptocare.app"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="doc-login-password">
                    Password
                  </label>
                  <PasswordInput
                    id="doc-login-password"
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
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
                  {loading ? 'Signing in...' : 'Enter Doctor Dashboard →'}
                </button>

                <div className="auth-switch-note">
                  Need to register?{' '}
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => switchTab('register')}
                  >
                    Click &apos;Doctor Registration&apos; tab above
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegister}>
                <h2 className="auth-card-title">Doctor Registration</h2>
                <p className="auth-card-sub">Create your practitioner account to manage clinics.</p>

                <div className="form-group">
                  <label className="form-label" htmlFor="doc-reg-name">
                    Full Name
                  </label>
                  <input
                    id="doc-reg-name"
                    type="text"
                    className="input"
                    placeholder="Dr. Anita Rao"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="doc-reg-email">
                    Email Address
                  </label>
                  <input
                    id="doc-reg-email"
                    type="email"
                    className="input"
                    placeholder="doctor@hospital.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label className="form-label" htmlFor="doc-reg-spec">
                      Specialization
                    </label>
                    <select
                      id="doc-reg-spec"
                      className="select"
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                    >
                      {SPECIALTIES.map((sp) => (
                        <option key={sp} value={sp}>
                          {sp}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="doc-reg-contact">
                      Contact Number
                    </label>
                    <input
                      id="doc-reg-contact"
                      type="text"
                      className="input"
                      placeholder="+919876543210"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="doc-reg-pass">
                    Password
                  </label>
                  <PasswordInput
                    id="doc-reg-pass"
                    minLength={6}
                    placeholder="Create a password (min 6 chars)"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                  />
                </div>

                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                  />
                  <span>I agree to the Practitioner Terms and Privacy Policy</span>
                </label>

                <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                  {loading ? 'Creating account...' : 'Register Doctor Account →'}
                </button>
              </form>
            )}

            <div className="doctor-auth-crosslinks">
              <Link to="/admin/login" className="auth-link-btn">
                Admin Login →
              </Link>
              <Link to="/" className="auth-link-btn">
                Patient Portal →
              </Link>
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
