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

const NAV_ITEMS = [
  { to: '/patient/overview', label: 'Profile / Overview', icon: HomeIcon },
  { to: '/patient/symptoms', label: 'Symptom Checker', icon: StethoscopeIcon },
  { to: '/patient/doctors', label: 'Find Doctors & Book', icon: DoctorIcon },
  { to: '/patient/appointments', label: 'My Appointments', icon: CalendarIcon },
  { to: '/patient/timeline', label: 'Health Timeline', icon: TimelineIcon },
  { to: '/patient/assistant', label: 'AI Assistant (Agent Chat)', icon: BotIcon },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [family, setFamily] = useState(null);

  useEffect(() => {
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
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  const displayName = family?.current?.full_name || user?.full_name || user?.email || 'Patient';
  const members = family?.members || (family?.current ? [family.current] : []);

  return (
    <aside className="sidebar no-print">
      <div className="sidebar-brand">
        <BrandLogo size={34} />
        <div>
          <div className="brand-title">SymptoCare AI</div>
          <div className="brand-subtitle">Intelligent Patient Care Platform</div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Patient portal navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => `sidebar-link ${isActive ? 'is-active' : ''}`}
            >
              <Icon />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        {members.length > 0 && (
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
          <span className="truncate">{displayName} (Self)</span>
        </div>

        <button type="button" className="sidebar-logout" onClick={handleLogout}>
          <LogoutIcon />
          <span>Log Out</span>
        </button>
      </div>
    </aside>
  );
}
