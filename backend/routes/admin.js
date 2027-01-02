const express = require('express');
const axios = require('axios');
const { supabase } = require('../config/supabase');
const authMiddleware = require('../middleware/auth');
const {
  notifyUrgentAlert,
  notifyAssignedDoctorUrgentAlert,
} = require('../services/mailer');
const { withEscalatedFlag } = require('../helpers/alerts');
const { logTimeline } = require('../services/timeline');

const router = express.Router();
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  return next();
}

router.use(authMiddleware, requireAdmin);

router.get('/doctors', async (_req, res) => {
  try {
    const { data, error } = await supabase
      .from('doctors')
      .select('id, user_id, specialization, contact, available_slots, created_at, users(email, full_name)')
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.json({ doctors: data || [] });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch doctors' });
  }
});

router.post('/doctors', async (req, res) => {
  try {
    const { email, password, full_name, specialization, contact, available_slots } = req.body || {};
    if (!email || !password || !specialization) {
      return res.status(400).json({ error: 'email, password, and specialization are required' });
    }

    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (createErr || !created?.user) {
      return res.status(400).json({ error: createErr?.message || 'Failed to create doctor auth user' });
    }

    const userId = created.user.id;
    const { error: userErr } = await supabase.from('users').insert({
      id: userId,
      email,
      full_name: full_name || null,
      role: 'doctor',
    });

    if (userErr) {
      return res.status(400).json({ error: userErr.message });
    }

    const { data: doctor, error: docErr } = await supabase
      .from('doctors')
      .insert({
        user_id: userId,
        specialization,
        contact: contact || null,
        available_slots: Array.isArray(available_slots) ? available_slots : [],
      })
      .select('*')
      .single();

    if (docErr) {
      return res.status(400).json({ error: docErr.message });
    }

    return res.status(201).json({ doctor });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to add doctor' });
  }
});

router.put('/doctors/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { specialization, contact, available_slots } = req.body || {};
    const updates = {};
    if (specialization !== undefined) updates.specialization = specialization;
    if (contact !== undefined) updates.contact = contact;
    if (available_slots !== undefined) updates.available_slots = available_slots;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No fields provided to update' });
    }

    const { data, error } = await supabase
      .from('doctors')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }
    return res.json({ doctor: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update doctor' });
  }
});

router.get('/alerts', async (_req, res) => {
  try {
    const { data, error } = await supabase
      .from('urgent_alerts')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const alerts = withEscalatedFlag(data);
    const patientIds = [...new Set(alerts.map((a) => a.patient_id).filter(Boolean))];
    const doctorIds = [...new Set(alerts.map((a) => a.assigned_doctor_id).filter(Boolean))];

    const [patientsRes, doctorsRes, logsRes, allAlertsRes, apptsRes] = await Promise.all([
      patientIds.length
        ? supabase
            .from('patients')
            .select('id, age, gender, users(full_name, email)')
            .in('id', patientIds)
        : Promise.resolve({ data: [] }),
      doctorIds.length
        ? supabase
            .from('doctors')
            .select('id, specialization, users(full_name, email)')
            .in('id', doctorIds)
        : Promise.resolve({ data: [] }),
      patientIds.length
        ? supabase.from('symptom_logs').select('patient_id').in('patient_id', patientIds)
        : Promise.resolve({ data: [] }),
      patientIds.length
        ? supabase.from('urgent_alerts').select('patient_id').in('patient_id', patientIds)
        : Promise.resolve({ data: [] }),
      patientIds.length
        ? supabase.from('appointments').select('patient_id').in('patient_id', patientIds)
        : Promise.resolve({ data: [] }),
    ]);

    const patientMap = new Map((patientsRes.data || []).map((p) => [p.id, p]));
    const doctorMap = new Map((doctorsRes.data || []).map((d) => [d.id, d]));

    const logCounts = new Map();
    for (const r of logsRes.data || []) {
      logCounts.set(r.patient_id, (logCounts.get(r.patient_id) || 0) + 1);
    }
    const alertCounts = new Map();
    for (const r of allAlertsRes.data || []) {
      alertCounts.set(r.patient_id, (alertCounts.get(r.patient_id) || 0) + 1);
    }
    const apptCounts = new Map();
    for (const r of apptsRes.data || []) {
      apptCounts.set(r.patient_id, (apptCounts.get(r.patient_id) || 0) + 1);
    }

    const enriched = alerts.map((a) => {
      const pat = patientMap.get(a.patient_id);
      const doc = a.assigned_doctor_id ? doctorMap.get(a.assigned_doctor_id) : null;
      return {
        ...a,
        patient: pat
          ? {
              id: pat.id,
              full_name: pat.users?.full_name || null,
              email: pat.users?.email || null,
              age: pat.age,
              gender: pat.gender,
            }
          : null,
        assigned_doctor: doc
          ? {
              id: doc.id,
              specialization: doc.specialization,
              full_name: doc.users?.full_name || null,
              email: doc.users?.email || null,
            }
          : null,
        history_counts: {
          total_symptom_logs: logCounts.get(a.patient_id) || 0,
          urgent_alerts_count: alertCounts.get(a.patient_id) || 0,
          total_appointments: apptCounts.get(a.patient_id) || 0,
        },
      };
    });

    return res.json({ alerts: enriched });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch alerts' });
  }
});

router.post('/urgent-alerts/:id/assign', async (req, res) => {
  try {
    const { id } = req.params;
    const { doctor_id } = req.body || {};
    if (!doctor_id) {
      return res.status(400).json({ error: 'doctor_id is required' });
    }

    const { data: doctor, error: docErr } = await supabase
      .from('doctors')
      .select('id, specialization, user_id, users(id, full_name, email)')
      .eq('id', doctor_id)
      .single();

    if (docErr || !doctor) {
      return res.status(404).json({ error: 'Doctor not found' });
    }

    const nowIso = new Date().toISOString();
    const { data: alert, error: updateErr } = await supabase
      .from('urgent_alerts')
      .update({
        status: 'assigned',
        assigned_doctor_id: doctor.id,
        assigned_at: nowIso,
        acknowledged: true,
        acknowledged_at: nowIso,
        acknowledged_by: req.user.id,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr || !alert) {
      return res.status(400).json({ error: updateErr?.message || 'Failed to assign alert' });
    }

    const emailStatus = await notifyAssignedDoctorUrgentAlert(alert, doctor);

    await supabase
      .from('urgent_alerts')
      .update({ notification_status: `doctor_assigned:${emailStatus}` })
      .eq('id', id);

    await logTimeline(alert.patient_id, 'urgent_doctor_assigned', {
      alert_id: alert.id,
      doctor_id: doctor.id,
      doctor_name: doctor.users?.full_name || null,
      specialization: doctor.specialization,
    });

    return res.json({
      ok: true,
      status: 'assigned',
      alert: { ...alert, notification_status: `doctor_assigned:${emailStatus}` },
      doctor_notified: emailStatus,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to assign urgent alert' });
  }
});

router.post('/urgent-alerts/:id/mark-non-urgent', async (req, res) => {
  try {
    const { id } = req.params;
    const nowIso = new Date().toISOString();

    const { data: alert, error: updateErr } = await supabase
      .from('urgent_alerts')
      .update({
        status: 'non_urgent',
        acknowledged: true,
        acknowledged_at: nowIso,
        acknowledged_by: req.user.id,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (updateErr || !alert) {
      return res.status(400).json({ error: updateErr?.message || 'Failed to mark alert non-urgent' });
    }

    await logTimeline(alert.patient_id, 'urgent_marked_non_urgent', {
      alert_id: alert.id,
      matched_pattern: alert.matched_pattern,
    });

    return res.json({ ok: true, status: 'non_urgent', alert });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to mark alert non-urgent' });
  }
});

router.post('/alerts/:id/acknowledge', async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabase
      .from('urgent_alerts')
      .update({
        acknowledged: true,
        acknowledged_at: new Date().toISOString(),
        acknowledged_by: req.user.id,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }
    return res.json({ alert: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to acknowledge alert' });
  }
});

router.get('/rules', async (_req, res) => {
  try {
    const { data, error } = await supabase
      .from('rules')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.json({ rules: data || [] });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch rules' });
  }
});

router.post('/rules', async (req, res) => {
  try {
    const { pattern, severity } = req.body || {};
    if (!pattern || !String(pattern).trim()) {
      return res.status(400).json({ error: 'pattern is required' });
    }

    const { data, error } = await supabase
      .from('rules')
      .insert({
        pattern: String(pattern).trim(),
        severity: severity || 'high',
        active: true,
      })
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }
    return res.status(201).json({ rule: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create rule' });
  }
});

router.put('/rules/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { pattern, severity, active } = req.body || {};
    const updates = {};
    if (pattern !== undefined) updates.pattern = pattern;
    if (severity !== undefined) updates.severity = severity;
    if (active !== undefined) updates.active = active;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No fields provided to update' });
    }

    const { data, error } = await supabase
      .from('rules')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }
    return res.json({ rule: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update rule' });
  }
});

router.delete('/rules/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { error } = await supabase.from('rules').delete().eq('id', id);
    if (error) {
      return res.status(400).json({ error: error.message });
    }
    return res.json({ ok: true, id });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete rule' });
  }
});

router.get('/reports', async (_req, res) => {
  try {
    const [
      totalAlertsRes,
      ackAlertsRes,
      totalApptsRes,
      totalLogsRes,
      urgentLogsRes,
    ] = await Promise.all([
      supabase.from('urgent_alerts').select('*', { count: 'exact', head: true }),
      supabase.from('urgent_alerts').select('*', { count: 'exact', head: true }).eq('acknowledged', true),
      supabase.from('appointments').select('*', { count: 'exact', head: true }),
      supabase.from('symptom_logs').select('*', { count: 'exact', head: true }),
      supabase.from('symptom_logs').select('*', { count: 'exact', head: true }).eq('is_urgent', true),
    ]);

    return res.json({
      total_alerts: totalAlertsRes.count || 0,
      acknowledged_alerts: ackAlertsRes.count || 0,
      total_appointments: totalApptsRes.count || 0,
      total_symptom_logs: totalLogsRes.count || 0,
      urgent_symptom_logs: urgentLogsRes.count || 0,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate reports' });
  }
});

router.get('/notifications', async (_req, res) => {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.json({ notifications: data || [] });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch notifications' });
  }
});

router.post('/notify-urgent', async (req, res) => {
  try {
    const { alert_id } = req.body || {};
    if (!alert_id) {
      return res.status(400).json({ error: 'alert_id is required' });
    }
    const result = await notifyUrgentAlert(alert_id);
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to notify urgent alert' });
  }
});

router.get('/appointments', async (_req, res) => {
  try {
    const { data, error } = await supabase
      .from('appointments')
      .select(
        'id, patient_id, doctor_id, slot_time, status, reminder_sent, created_at, ' +
          'patients(id, users(full_name, email)), ' +
          'doctors(id, specialization, users(full_name, email))'
      )
      .order('slot_time', { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const appointments = data || [];
    const summary = {
      total: appointments.length,
      booked: 0,
      completed: 0,
      cancelled: 0,
      rescheduled: 0,
    };

    for (const appt of appointments) {
      if (appt.status && Object.prototype.hasOwnProperty.call(summary, appt.status)) {
        summary[appt.status] += 1;
      }
    }

    return res.json({ summary, appointments });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch appointments' });
  }
});

router.post('/test-rule', async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: 'text is required' });
    }
    const aiRes = await axios.post(`${AI_SERVICE_URL}/urgent-check`, { text });
    return res.json(aiRes.data);
  } catch (err) {
    const status = err.response?.status || 500;
    const message = err.response?.data?.detail || err.message || 'Rule test failed';
    return res.status(status).json({ error: message });
  }
});

router.get('/system-status', async (_req, res) => {
  try {
    let ai_service = 'down';
    try {
      const healthRes = await axios.get(`${AI_SERVICE_URL}/health`, { timeout: 2000 });
      if (healthRes.data?.status === 'ok') {
        ai_service = 'ok';
      }
    } catch (_err) {
      ai_service = 'down';
    }

    const [usersRes, doctorsRes, patientsRes, apptsRes, alertsRes, rulesRes] = await Promise.all([
      supabase.from('users').select('*', { count: 'exact', head: true }),
      supabase.from('doctors').select('*', { count: 'exact', head: true }),
      supabase.from('patients').select('*', { count: 'exact', head: true }),
      supabase.from('appointments').select('*', { count: 'exact', head: true }),
      supabase.from('urgent_alerts').select('*', { count: 'exact', head: true }),
      supabase.from('rules').select('*', { count: 'exact', head: true }),
    ]);

    return res.json({
      backend: 'ok',
      ai_service,
      counts: {
        users: usersRes.count || 0,
        doctors: doctorsRes.count || 0,
        patients: patientsRes.count || 0,
        appointments: apptsRes.count || 0,
        urgent_alerts: alertsRes.count || 0,
        rules: rulesRes.count || 0,
      },
      checked_at: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to check system status' });
  }
});

module.exports = router;
