import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../auth';
import {
  BotIcon,
  BrandLogo,
  CalendarIcon,
  DoctorIcon,
  HomeIcon,
  LogoutIcon,
  StethoscopeIcon,
  TimelineIcon,
} from './Icons';

const PATIENT_NAV_ITEMS = [
  { to: '/patient/overview', label: 'Profile / Overview', icon: HomeIcon },
  { to: '/patient/symptoms', label: 'Symptom Checker', icon: StethoscopeIcon },
  { to: '/patient/doctors', label: 'Find Doctors & Book', icon: DoctorIcon },
  { to: '/patient/appointments', label: 'My Appointments', icon: CalendarIcon },
  { to: '/patient/timeline', label: 'Health Timeline', icon: TimelineIcon },
  { to: '/patient/assistant', label: 'AI Assistant (Agent Chat)', icon: BotIcon },
];

export default function Sidebar({
  navItems = PATIENT_NAV_ITEMS,
  portalTag = null,
  portalTagVariant = 'teal',
  showFamily = true,
  logoutTo = '/',
  userSubtitle = null,
  mobileOpen = false,
  onClose = null,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [family, setFamily] = useState(null);

  useEffect(() => {
    if (!showFamily) return;
    let mounted = true;
    api
      .get('/patient/family')
      .then((res) => {
        if (mounted) setFamily(res.data);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [showFamily]);

  const handleLogout = () => {
    if (onClose) onClose();
    logout();
    navigate(logoutTo, { replace: true });
  };

  const displayName = family?.current?.full_name || user?.full_name || user?.email || 'User';
  const members = family?.members || (family?.current ? [family.current] : []);

  return (
    <>
      {mobileOpen && (
        <div
          className="drawer-backdrop no-print"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar no-print ${mobileOpen ? 'is-open' : ''}`}>
        <div className="sidebar-brand" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <BrandLogo size={34} />
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">SymptoCare AI</div>
              <div className="brand-subtitle">Intelligent Patient Care Platform</div>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              className="drawer-close-btn"
              onClick={onClose}
              aria-label="Close navigation menu"
            >
              ×
            </button>
          )}
        </div>

        {portalTag && (
          <div className={`sidebar-portal-pill ${portalTagVariant === 'amber' ? 'is-amber' : ''}`}>
            {portalTag}
          </div>
        )}

        <nav className="sidebar-nav" aria-label="Portal navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => {
                  if (onClose) onClose();
                }}
                className={({ isActive }) => `sidebar-link ${isActive ? 'is-active' : ''}`}
              >
                <Icon />
                <span style={{ flex: 1 }}>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="sidebar-count-badge">{item.badge}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {showFamily && members.length > 0 && (
            <div className="family-card">
              <div className="family-card-label">Switch Household Profile</div>
              {members.map((m) => (
                <div
                  key={m.id}
                  className={`family-member ${m.id === family?.current?.id ? 'is-current' : ''}`}
                >
                  <span className="truncate">{m.full_name || m.email}</span>
                  <span className="family-tag">{m.id === family?.current?.id ? 'Self' : 'Member'}</span>
                </div>
              ))}
            </div>
          )}

          <div className="sidebar-user-pill">
            <div className="user-avatar-dot">{displayName.charAt(0).toUpperCase()}</div>
            <span className="truncate">
              {userSubtitle ? `${displayName} (${userSubtitle})` : `${displayName} (Self)`}
            </span>
          </div>

          <button type="button" className="sidebar-logout" onClick={handleLogout}>
            <LogoutIcon />
            <span>Log Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
