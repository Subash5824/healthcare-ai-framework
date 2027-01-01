import React, { useState } from 'react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

export default function PatientLayout({ title, subtitle, children }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="portal-shell">
      <Sidebar
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />
      <div className="portal-main">
        <TopBar
          title={title}
          subtitle={subtitle}
          onMenuClick={() => setMobileNavOpen(true)}
        />
        <main className="portal-content">{children}</main>
        <footer className="portal-footer no-print">
          This system provides symptom-based guidance and urgent alerts only. It is not a medical
          diagnosis system.
        </footer>
      </div>
    </div>
  );
}
