import React from 'react';
import { useAuth } from '../auth';
import Badge from './Badge';
import { AlertTriangleIcon, DownloadIcon } from './Icons';

export default function TopBar({ title, subtitle }) {
  const { user, canInstall, triggerInstall } = useAuth();

  return (
    <header className="topbar no-print">
      <div>
        <h1 className="topbar-title">{title}</h1>
        {subtitle && <p className="topbar-subtitle">{subtitle}</p>}
      </div>

      <div className="topbar-actions">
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

        {user && (
          <div className="topbar-user">
            <span className="topbar-user-name">{user.full_name || user.email}</span>
            <Badge variant="teal">Patient</Badge>
          </div>
        )}
      </div>
    </header>
  );
}
