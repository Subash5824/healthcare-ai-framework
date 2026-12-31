import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/Icons';

export default function AdminAuthPlaceholder() {
  return (
    <div className="auth-page" style={{ justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
          <BrandLogo size={42} />
        </div>
        <h1 className="auth-card-title">Admin Portal</h1>
        <p className="auth-card-sub">
          Admin dashboard UI (`/api/admin/*`) is coming next. Use the Patient or Doctor portals
          below in the meantime.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/doctor/login" className="btn btn-primary btn-sm">
            Doctor Login →
          </Link>
          <Link to="/" className="btn btn-outline btn-sm">
            Patient Portal →
          </Link>
        </div>
      </div>
    </div>
  );
}
