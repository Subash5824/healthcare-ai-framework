import React, { useEffect, useState } from 'react';
import api from '../api';
import {
  AlertTriangleIcon,
  BellIcon,
  CalendarIcon,
  DoctorIcon,
  HomeIcon,
  StethoscopeIcon,
  TimelineIcon,
} from './Icons';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

export default function AdminLayout({ title, subtitle, children }) {
  const [unackCount, setUnackCount] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    api
      .get('/admin/alerts')
      .then((res) => {
        if (!mounted) return;
        const list = res.data?.alerts || [];
        setUnackCount(list.filter((a) => !a.acknowledged).length);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const adminNavItems = [
    { to: '/admin/overview', label: 'Overview', icon: HomeIcon },
    { to: '/admin/doctors', label: 'Doctors', icon: DoctorIcon },
    { to: '/admin/appointments', label: 'Appointments Load', icon: CalendarIcon },
    { to: '/admin/alerts', label: 'Urgent Alerts', icon: AlertTriangleIcon, badge: unackCount },
    { to: '/admin/rules', label: 'Rule Studio', icon: StethoscopeIcon },
    { to: '/admin/reports', label: 'Reports', icon: TimelineIcon },
    { to: '/admin/notifications', label: 'Notifications', icon: BellIcon },
  ];

  return (
    <div className="portal-shell">
      <Sidebar
        navItems={adminNavItems}
        portalTag="Admin Portal"
        portalTagVariant="amber"
        showFamily={false}
        logoutTo="/admin/login"
        userSubtitle="Admin"
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />
      <div className="portal-main">
        <TopBar
          title={title}
          subtitle={subtitle}
          roleLabel="Admin"
          showEmergency={true}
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
