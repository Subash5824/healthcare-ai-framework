import React, { useEffect, useState } from 'react';
import api from '../api';
import {
  AlertTriangleIcon,
  CalendarIcon,
  DoctorIcon,
  HomeIcon,
  StethoscopeIcon,
  TimelineIcon,
} from './Icons';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

export default function DoctorLayout({ title, subtitle, children }) {
  const [unackCount, setUnackCount] = useState(0);
  const [specialization, setSpecialization] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get('/doctor/stats').catch(() => null),
      api.get('/doctor/profile').catch(() => null),
    ]).then(([statsRes, profRes]) => {
      if (!mounted) return;
      if (statsRes?.data) {
        setUnackCount(statsRes.data.unacknowledged_alerts || 0);
      }
      if (profRes?.data?.doctor?.specialization) {
        setSpecialization(profRes.data.doctor.specialization);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const doctorNavItems = [
    { to: '/doctor/overview', label: 'Overview', icon: HomeIcon },
    { to: '/doctor/appointments', label: 'My Appointments', icon: CalendarIcon },
    { to: '/doctor/availability', label: 'Availability', icon: StethoscopeIcon },
    { to: '/doctor/alerts', label: 'Urgent Alerts', icon: AlertTriangleIcon, badge: unackCount },
    { to: '/doctor/patients', label: 'Patient Records', icon: TimelineIcon },
    { to: '/doctor/profile', label: 'Profile', icon: DoctorIcon },
  ];

  return (
    <div className="portal-shell">
      <Sidebar
        navItems={doctorNavItems}
        portalTag="Doctor Portal"
        showFamily={false}
        logoutTo="/doctor/login"
        userSubtitle={specialization || 'Doctor'}
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />
      <div className="portal-main">
        <TopBar
          title={title}
          subtitle={subtitle}
          roleLabel="Doctor"
          showEmergency={false}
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
