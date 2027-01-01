import React from 'react';
import { useAuth } from '../auth';
import Badge from './Badge';
import { AlertTriangleIcon, DownloadIcon } from './Icons';

export default function TopBar({
  title,
  subtitle,
  roleLabel = 'Patient',
  showEmergency = true,
  onMenuClick = null,
}) {
  const { user, canInstall, triggerInstall } = useAuth();

  return (
    <header className="topbar no-print">
      <div className="topbar-left">
        {onMenuClick && (
          <button
            type="button"
            className="hamburger-btn"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        )}
        <div style={{ minWidth: 0 }}>
          <h1 className="topbar-title">{title}</h1>
          {subtitle && <p className="topbar-subtitle">{subtitle}</p>}
        </div>
      </div>

      <div className="topbar-actions">
        {canInstall && (
          <button type="button" className="btn btn-outline btn-sm" onClick={triggerInstall}>
            <DownloadIcon />
            <span>Install App</span>
          </button>
        )}

        {showEmergency && (
          <a href="tel:108" className="btn-emergency">
            <AlertTriangleIcon />
            <span className="emergency-full">Emergency? Call 108</span>
            <span className="emergency-short">108</span>
          </a>
        )}

        {user && (
          <div className="topbar-user">
            <span className="topbar-user-name">{user.full_name || user.email}</span>
            <Badge variant="teal">{roleLabel}</Badge>
          </div>
        )}
      </div>
    </header>
  );
}
