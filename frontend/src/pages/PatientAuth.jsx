import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import Badge from '../components/Badge';
import {
  AlertTriangleIcon,
  BellIcon,
  BrandLogo,
  CalendarIcon,
  DownloadIcon,
  StethoscopeIcon,
} from '../components/Icons';
import Modal from '../components/Modal';
import PasswordInput from '../components/PasswordInput';
import { getErrorMessage } from '../utils/booking';

export default function PatientAuth() {
  const { isAuthenticated, user, saveAuth, canInstall, triggerInstall } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('signin'); // 'signin' | 'register'
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  // Sign In state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(true);

  // New Patient OTP state
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');

  // Guest Symptom Check modal
  const [guestOpen, setGuestOpen] = useState(false);
  const [guestText, setGuestText] = useState('');
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestError, setGuestError] = useState('');
  const [guestResult, setGuestResult] = useState(null);

  // Staff login placeholder modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);

  if (isAuthenticated && user?.role === 'patient') {
    return <Navigate to="/patient/overview" replace />;
  }

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', {
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (res.data?.user?.role !== 'patient') {
        setError('This portal is for patients. Use Doctor/Admin portal for staff accounts.');
        return;
      }
      saveAuth({ token: res.data.token, user: res.data.user, keepSignedIn });
      navigate('/patient/overview', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to sign in'));
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!acceptedTerms) {
      setError('Please accept the Terms and Privacy Policy to continue.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/send-otp', {
        email: regEmail.trim(),
        full_name: fullName.trim(),
      });
      if (res.data?.ok) {
        setOtpSent(true);
        setNotice(
          `A 6-digit verification code was sent to ${regEmail.trim()} (expires in ${
            res.data.expires_in_minutes || 10
          } minutes).`
        );
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to send verification code'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/verify-otp', {
        email: regEmail.trim(),
        code: otpCode.trim(),
        password: regPassword,
        full_name: fullName.trim(),
        age: age ? Number(age) : undefined,
        gender: gender || undefined,
      });

      if (res.data?.token) {
        saveAuth({
          token: res.data.token,
          user: {
            id: res.data.user_id,
            email: regEmail.trim().toLowerCase(),
            full_name: fullName.trim(),
            role: 'patient',
          },
          keepSignedIn: true,
        });
        navigate('/patient/overview', { replace: true });
      } else {
        setOtpSent(false);
        setTab('signin');
        setLoginEmail(regEmail.trim());
        setNotice('Account created! Please sign in with your email and password.');
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid or expired code'));
    } finally {
      setLoading(false);
    }
  };

  const handleGuestCheck = async (e) => {
    e.preventDefault();
    setGuestError('');
    setGuestResult(null);
    if (!guestText.trim()) {
      setGuestError('Please describe your symptoms first.');
      return;
    }
    setGuestLoading(true);
    try {
      const res = await api.post('/patient/guest-symptoms', { text: guestText.trim() });
      setGuestResult(res.data);
    } catch (err) {
      setGuestError(getErrorMessage(err, 'Unable to run guest symptom check'));
    } finally {
      setGuestLoading(false);
    }
  };

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setError('');
    setNotice('');
  };

  return (
    <div className="auth-page">
      <div className="auth-topbar">
        {canInstall && (
          <button type="button" className="btn btn-outline btn-sm" onClick={triggerInstall}>
            <DownloadIcon />
            <span>Install App</span>
          </button>
        )}
        <a href="tel:108" className="btn-emergency">
          <AlertTriangleIcon />
          <span>Emergency? Call 108</span>
        </a>
      </div>

      <div className="auth-main">
        <div>
          <div className="auth-brand-row">
            <BrandLogo size={42} />
            <div>
              <div className="auth-brand-name">SymptoCare AI</div>
              <div className="auth-brand-sub">Intelligent Patient Care Platform</div>
            </div>
          </div>

          <h1 className="auth-hero-title">
            {tab === 'signin' ? 'Welcome Back' : 'Get Started Easily'}
          </h1>
          <p className="auth-hero-desc">
            {tab === 'signin'
              ? 'Sign in to check symptoms, book slots, and view your timeline.'
              : 'Create your free account in under a minute to get care and book slots.'}
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature-card">
              <div className="auth-feature-icon">
                <StethoscopeIcon />
              </div>
              <div>
                <div className="auth-feature-title">Check Symptoms</div>
                <div className="auth-feature-sub">Tap, speak, or type how you feel</div>
              </div>
            </div>

            <div className="auth-feature-card">
              <div className="auth-feature-icon">
                <BellIcon />
              </div>
              <div>
                <div className="auth-feature-title">Urgent Screening</div>
                <div className="auth-feature-sub">Automatic check for critical signs</div>
              </div>
            </div>

            <div className="auth-feature-card">
              <div className="auth-feature-icon">
                <CalendarIcon />
              </div>
              <div>
                <div className="auth-feature-title">Quick Booking</div>
                <div className="auth-feature-sub">Book open slots with matched doctors</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-teal-outline"
            onClick={() => {
              setGuestOpen(true);
              setGuestError('');
              setGuestResult(null);
            }}
          >
            Try Symptom Check First (Guest) →
          </button>
        </div>

        <div>
          <div className="auth-card">
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'signin'}
                className={`auth-tab ${tab === 'signin' ? 'is-active' : ''}`}
                onClick={() => switchTab('signin')}
              >
                Regular Patient
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'register'}
                className={`auth-tab ${tab === 'register' ? 'is-active' : ''}`}
                onClick={() => switchTab('register')}
              >
                New Patient
              </button>
            </div>

            {error && <div className="error-inline">{error}</div>}
            {notice && <div className="success-inline">{notice}</div>}

            {tab === 'signin' ? (
              <form onSubmit={handleSignIn}>
                <h2 className="auth-card-title">Sign In</h2>
                <p className="auth-card-sub">Enter your email and password to access your dashboard</p>

                <div className="form-group">
                  <label className="form-label" htmlFor="login-email">
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    className="input"
                    placeholder="you@email.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="login-password">
                    Password
                  </label>
                  <PasswordInput
                    id="login-password"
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
                  {loading ? 'Signing in...' : 'Enter Patient Dashboard →'}
                </button>

                <div className="auth-switch-note">
                  New patient?{' '}
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => switchTab('register')}
                  >
                    Switch to New Patient tab
                  </button>
                </div>
              </form>
            ) : !otpSent ? (
              <form onSubmit={handleSendOtp}>
                <h2 className="auth-card-title">Create Account</h2>
                <p className="auth-card-sub">Only basic details needed to get started</p>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-name">
                    Full Name
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    className="input"
                    placeholder="Enter your full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-email">
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    className="input"
                    placeholder="For 6-digit code and reminders"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label className="form-label" htmlFor="reg-age">
                      Age (Optional)
                    </label>
                    <input
                      id="reg-age"
                      type="number"
                      min="0"
                      max="120"
                      className="input"
                      placeholder="Optional"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="reg-gender">
                      Gender (Optional)
                    </label>
                    <select
                      id="reg-gender"
                      className="select"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                    >
                      <option value="">Optional</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-password">
                    Password
                  </label>
                  <PasswordInput
                    id="reg-password"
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
                  <span>I agree to the Terms and Privacy Policy</span>
                </label>

                <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                  {loading ? 'Sending code...' : 'Send 6-Digit Code & Create Account →'}
                </button>

                <div className="auth-switch-note">
                  Already registered?{' '}
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => switchTab('signin')}
                  >
                    Switch to Regular Patient tab
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp}>
                <h2 className="auth-card-title">Verify Email Code</h2>
                <p className="auth-card-sub">Enter the 6-digit code sent to {regEmail}</p>

                <div className="form-group">
                  <label className="form-label" htmlFor="otp-code">
                    6-Digit Verification Code
                  </label>
                  <input
                    id="otp-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    className="input"
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                  {loading ? 'Verifying...' : 'Verify & Create Account →'}
                </button>

                <div className="auth-switch-note">
                  <button
                    type="button"
                    className="auth-link-btn"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpCode('');
                      setError('');
                      setNotice('');
                    }}
                  >
                    Change details or resend code
                  </button>
                </div>
              </form>
            )}
          </div>

          <button
            type="button"
            className="auth-staff-link"
            onClick={() => setStaffModalOpen(true)}
          >
            Doctor / Admin Login
          </button>
        </div>
      </div>

      <footer className="portal-footer">
        This system provides symptom-based guidance and urgent alerts only. It is not a medical
        diagnosis system.
      </footer>

      <Modal
        open={guestOpen}
        title="Guest Symptom Check"
        onClose={() => setGuestOpen(false)}
      >
        <form onSubmit={handleGuestCheck}>
          <div className="form-group">
            <label className="form-label" htmlFor="guest-symptoms">
              Describe your symptoms
            </label>
            <textarea
              id="guest-symptoms"
              className="textarea"
              placeholder="e.g. I have fever and cough since yesterday"
              value={guestText}
              onChange={(e) => setGuestText(e.target.value)}
            />
          </div>

          {guestError && <div className="error-inline">{guestError}</div>}

          <button type="submit" className="btn btn-primary btn-block" disabled={guestLoading}>
            {guestLoading ? 'Analyzing...' : 'Check Symptoms Now →'}
          </button>
        </form>

        {guestResult && guestResult.urgent && (
          <div className="banner-red">
            <div style={{ fontWeight: 700, marginBottom: 6 }}>
              Urgent Screening Triggered: {guestResult.matched_pattern}
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>
              Potential critical symptom detected. Please seek immediate emergency medical care.
            </p>
            <a href="tel:108" className="btn-emergency">
              <AlertTriangleIcon />
              <span>Emergency? Call 108</span>
            </a>
          </div>
        )}

        {guestResult && !guestResult.urgent && (
          <div className="banner-green">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong>Recommended Specialty: {guestResult.final_specialty}</strong>
              <Badge variant="teal">{Math.round((guestResult.confidence || 0) * 100)}% confidence</Badge>
            </div>
            <div className="chip-row">
              <Badge variant={guestResult.routing === 'normal' ? 'green' : 'amber'}>
                {guestResult.routing}
              </Badge>
              {(guestResult.keywords || []).map((kw) => (
                <Badge key={kw} variant="neutral">
                  {kw}
                </Badge>
              ))}
              {(guestResult.negated_matches || []).map((neg) => (
                <Badge key={neg.pattern} variant="blue">
                  Negation Check: &apos;{neg.pattern}&apos; negated
                </Badge>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={staffModalOpen}
        title="Doctor / Admin Portal"
        onClose={() => setStaffModalOpen(false)}
      >
        <p style={{ marginTop: 0, fontSize: 14, color: '#475569', lineHeight: 1.6 }}>
          Practitioners can sign in or register on the Doctor Portal. Admin Portal UI is coming next.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Link
            to="/doctor/login"
            className="btn btn-primary btn-block"
            onClick={() => setStaffModalOpen(false)}
          >
            Go to Doctor Portal →
          </Link>
          <button
            type="button"
            className="btn btn-outline btn-block"
            onClick={() => setStaffModalOpen(false)}
          >
            Back to Patient Sign In
          </button>
        </div>
      </Modal>
    </div>
  );
}
