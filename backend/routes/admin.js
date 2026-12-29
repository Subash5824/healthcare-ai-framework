const express = require('express');
const { supabase } = require('../config/supabase');
const authMiddleware = require('../middleware/auth');
const { notifyUrgentAlert } = require('../services/mailer');
const { withEscalatedFlag } = require('../helpers/alerts');

const router = express.Router();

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
    return res.json({ alerts: withEscalatedFlag(data) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch alerts' });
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

module.exports = router;
