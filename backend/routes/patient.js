const express = require('express');
const axios = require('axios');
const { supabase } = require('../config/supabase');
const authMiddleware = require('../middleware/auth');
const { logTimeline } = require('../services/timeline');
const { notifyUrgentAlert, notifyAdminUrgentRequest } = require('../services/mailer');

const router = express.Router();
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

router.post('/guest-symptoms', async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: 'Symptom text is required' });
    }

    const urgentRes = await axios.post(`${AI_SERVICE_URL}/urgent-check`, { text });
    const urgentData = urgentRes.data;

    if (urgentData.urgent) {
      return res.json({
        urgent: true,
        matched_pattern: urgentData.matched_pattern,
      });
    }

    const predictRes = await axios.post(`${AI_SERVICE_URL}/predict`, { text });
    return res.json({
      urgent: false,
      ...predictRes.data,
      negated_matches: urgentData.negated_matches || [],
    });
  } catch (err) {
    const status = err.response?.status || 500;
    const message = err.response?.data?.detail || err.message || 'Failed to process symptoms';
    return res.status(status).json({ error: message });
  }
});

async function getPatientByUserId(userId) {
  const { data, error } = await supabase
    .from('patients')
    .select('id, user_id, age, gender, medical_history')
    .eq('user_id', userId)
    .single();
  if (error || !data) {
    return null;
  }
  return data;
}

router.post('/symptoms', authMiddleware, async (req, res) => {
  try {
    const { text, verify_first = false, skip_urgent_screen = false } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: 'Symptom text is required' });
    }

    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const urgentRes = await axios.post(`${AI_SERVICE_URL}/urgent-check`, { text });
    const urgentData = urgentRes.data;

    if (urgentData.urgent && !skip_urgent_screen) {
      const { error: logErr } = await supabase.from('symptom_logs').insert({
        patient_id: patient.id,
        raw_text: text,
        is_urgent: true,
      });
      if (logErr) {
        return res.status(500).json({ error: logErr.message });
      }

      if (verify_first) {
        return res.json({
          urgent: true,
          matched_pattern: urgentData.matched_pattern,
          verification_required: true,
        });
      }

      const { data: alertRow, error: alertErr } = await supabase
        .from('urgent_alerts')
        .insert({
          patient_id: patient.id,
          symptom_text: text,
          matched_pattern: urgentData.matched_pattern,
        })
        .select('id')
        .single();
      if (alertErr) {
        return res.status(500).json({ error: alertErr.message });
      }

      await logTimeline(patient.id, 'urgent_alert', {
        matched_pattern: urgentData.matched_pattern,
      });

      if (alertRow?.id) {
        try {
          await notifyUrgentAlert(alertRow.id);
        } catch (notifyErr) {
          console.error('notifyUrgentAlert error:', notifyErr.message);
        }
      }

      return res.json({
        urgent: true,
        matched_pattern: urgentData.matched_pattern,
      });
    }

    const predictRes = await axios.post(`${AI_SERVICE_URL}/predict`, { text });
    const predictData = predictRes.data;

    const { error: logErr } = await supabase.from('symptom_logs').insert({
      patient_id: patient.id,
      raw_text: text,
      predicted_specialty: predictData.final_specialty,
      confidence: predictData.confidence,
      explanation: {
        keywords: predictData.keywords,
        raw_predicted_specialty: predictData.predicted_specialty,
        routing: predictData.routing,
        oov_guard_triggered: predictData.oov_guard_triggered,
      },
      is_urgent: false,
    });
    if (logErr) {
      return res.status(500).json({ error: logErr.message });
    }

    await logTimeline(patient.id, 'symptom_submitted', {
      specialty: predictData.final_specialty,
      confidence: predictData.confidence,
      routing: predictData.routing,
    });

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { count: trendCount } = await supabase
      .from('symptom_logs')
      .select('*', { count: 'exact', head: true })
      .eq('patient_id', patient.id)
      .eq('predicted_specialty', predictData.final_specialty)
      .gte('created_at', thirtyDaysAgo);

    const count = trendCount || 0;

    return res.json({
      urgent: false,
      ...predictData,
      negated_matches: urgentData.negated_matches || [],
      trend: {
        recurring: count >= 2,
        count,
        specialty: predictData.final_specialty,
        window_days: 30,
      },
    });
  } catch (err) {
    const status = err.response?.status || 500;
    const message = err.response?.data?.detail || err.message || 'Failed to process symptoms';
    return res.status(status).json({ error: message });
  }
});

router.get('/doctors', authMiddleware, async (req, res) => {
  try {
    const { specialization } = req.query;
    let query = supabase
      .from('doctors')
      .select('id, user_id, specialization, contact, available_slots, created_at, users(full_name, email)');

    if (specialization) {
      query = query.ilike('specialization', String(specialization).trim());
    }

    const { data, error } = await query;
    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.json({ doctors: data || [] });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch doctors' });
  }
});

router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('patients')
      .select('id, user_id, age, gender, medical_history, created_at, users(full_name, email)')
      .eq('user_id', req.user.id)
      .single();

    if (error || !data) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    return res.json({ profile: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch patient profile' });
  }
});

router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const { full_name, age, gender, medical_history } = req.body || {};

    if (full_name !== undefined) {
      const { error: userErr } = await supabase
        .from('users')
        .update({ full_name })
        .eq('id', req.user.id);
      if (userErr) {
        return res.status(400).json({ error: userErr.message });
      }
    }

    const patientUpdates = {};
    if (age !== undefined) patientUpdates.age = age;
    if (gender !== undefined) patientUpdates.gender = gender;
    if (medical_history !== undefined) patientUpdates.medical_history = medical_history;

    if (Object.keys(patientUpdates).length > 0) {
      const { error: patErr } = await supabase
        .from('patients')
        .update(patientUpdates)
        .eq('user_id', req.user.id);
      if (patErr) {
        return res.status(400).json({ error: patErr.message });
      }
    }

    const { data: updated, error: fetchErr } = await supabase
      .from('patients')
      .select('id, user_id, age, gender, medical_history, created_at, users(full_name, email)')
      .eq('user_id', req.user.id)
      .single();

    if (fetchErr || !updated) {
      return res.status(500).json({ error: fetchErr?.message || 'Failed to load updated profile' });
    }

    return res.json({ profile: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update patient profile' });
  }
});

router.get('/timeline', authMiddleware, async (req, res) => {
  try {
    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: events, error: eventsErr }, { data: recentLogs, error: logsErr }] =
      await Promise.all([
        supabase
          .from('health_timeline')
          .select('id, patient_id, event_type, event_data, created_at')
          .eq('patient_id', patient.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('symptom_logs')
          .select('predicted_specialty')
          .eq('patient_id', patient.id)
          .not('predicted_specialty', 'is', null)
          .gte('created_at', thirtyDaysAgo),
      ]);

    if (eventsErr) {
      return res.status(500).json({ error: eventsErr.message });
    }
    if (logsErr) {
      return res.status(500).json({ error: logsErr.message });
    }

    const specialtyCounts = new Map();
    for (const row of recentLogs || []) {
      const spec = row.predicted_specialty;
      if (spec) {
        specialtyCounts.set(spec, (specialtyCounts.get(spec) || 0) + 1);
      }
    }

    const trend_summary = Array.from(specialtyCounts.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([specialty, count]) => ({ specialty, count }));

    return res.json({
      patient_id: patient.id,
      events: events || [],
      trend_summary,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch timeline' });
  }
});

router.get('/prescriptions', authMiddleware, async (req, res) => {
  try {
    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const { data, error } = await supabase
      .from('consultations')
      .select(
        'id, appointment_id, notes, prescription, follow_up, created_at, ' +
          'appointments!inner(patient_id), ' +
          'doctors(specialization, users(full_name))'
      )
      .eq('appointments.patient_id', patient.id)
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const prescriptions = (data || []).map((row) => ({
      id: row.id,
      appointment_id: row.appointment_id,
      notes: row.notes,
      prescription: row.prescription,
      follow_up: row.follow_up,
      created_at: row.created_at,
      doctor_name: row.doctors?.users?.full_name || null,
      specialization: row.doctors?.specialization || null,
    }));

    return res.json(prescriptions);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch prescriptions' });
  }
});

router.get('/family', authMiddleware, async (req, res) => {
  try {
    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const current = {
      id: patient.id,
      full_name: req.user.full_name || null,
      email: req.user.email,
    };

    return res.json({
      current,
      members: [current],
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch family profile' });
  }
});

router.post('/urgent-confirm', authMiddleware, async (req, res) => {
  try {
    const { symptom_text, matched_pattern, qa_answers, callback_phone } = req.body || {};
    if (!symptom_text || !String(symptom_text).trim()) {
      return res.status(400).json({ error: 'symptom_text is required' });
    }

    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const cleanedDigits = String(callback_phone || '')
      .replace(/[\s\-()]/g, '')
      .replace(/^\+91/, '');
    if (!/^\d{10}$/.test(cleanedDigits)) {
      return res.status(400).json({
        error: 'Please enter a valid 10-digit callback mobile number.',
      });
    }

    let answersList = [];
    if (Array.isArray(qa_answers)) {
      answersList = qa_answers.map(Boolean);
    } else if (qa_answers && typeof qa_answers === 'object') {
      answersList = Object.entries(qa_answers)
        .filter(([k]) => k !== 'score')
        .map(([, v]) => Boolean(v));
    }

    const score = answersList.filter(Boolean).length;
    if (score < 2) {
      return res.status(400).json({
        error: 'Verification score is below urgent escalation threshold. Please proceed with regular booking.',
        score,
      });
    }

    const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { data: recentAlerts, error: recentErr } = await supabase
      .from('urgent_alerts')
      .select('id, created_at, status')
      .eq('patient_id', patient.id)
      .gte('created_at', thirtyMinsAgo)
      .order('created_at', { ascending: false })
      .limit(5);

    if (recentErr) {
      return res.status(500).json({ error: recentErr.message });
    }

    const activeRecent = (recentAlerts || []).find((a) => a.status !== 'non_urgent');
    if (activeRecent) {
      const nextAllowed = new Date(
        new Date(activeRecent.created_at).getTime() + 30 * 60 * 1000
      ).toISOString();
      return res.status(429).json({
        error:
          'An existing pending urgent request was already submitted within the last 30 minutes. Please wait before submitting another or call 108 for immediate emergency help.',
        cooldown_minutes: 30,
        next_allowed_at: nextAllowed,
      });
    }

    const [logsCountRes, alertsCountRes, apptsCountRes] = await Promise.all([
      supabase
        .from('symptom_logs')
        .select('*', { count: 'exact', head: true })
        .eq('patient_id', patient.id),
      supabase
        .from('urgent_alerts')
        .select('*', { count: 'exact', head: true })
        .eq('patient_id', patient.id),
      supabase
        .from('appointments')
        .select('*', { count: 'exact', head: true })
        .eq('patient_id', patient.id),
    ]);

    const history_counts = {
      total_symptom_logs: logsCountRes.count || 0,
      urgent_alerts_count: alertsCountRes.count || 0,
      total_appointments: apptsCountRes.count || 0,
    };

    const qaPayload =
      qa_answers && typeof qa_answers === 'object' && !Array.isArray(qa_answers)
        ? { ...qa_answers, score }
        : { answers: answersList, score };

    const { data: alertRow, error: insertErr } = await supabase
      .from('urgent_alerts')
      .insert({
        patient_id: patient.id,
        symptom_text: String(symptom_text).trim(),
        matched_pattern: matched_pattern || 'Urgent Verification',
        status: 'pending',
        callback_phone: cleanedDigits,
        qa_answers: qaPayload,
      })
      .select('*')
      .single();

    if (insertErr) {
      return res.status(500).json({ error: insertErr.message });
    }

    await logTimeline(patient.id, 'urgent_request_sent_to_admin', {
      alert_id: alertRow.id,
      matched_pattern: alertRow.matched_pattern,
      verification_score: score,
      callback_phone: cleanedDigits,
      status: 'pending',
    });

    let notifyResult = { notification_status: 'pending' };
    try {
      notifyResult = await notifyAdminUrgentRequest(alertRow.id, history_counts);
    } catch (notifyErr) {
      console.error('notifyAdminUrgentRequest error:', notifyErr.message);
    }

    return res.status(200).json({
      ok: true,
      urgent: true,
      status: alertRow.status || 'pending',
      alert_id: alertRow.id,
      alert: {
        ...alertRow,
        notification_status: notifyResult.notification_status || alertRow.notification_status,
      },
      history_counts,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to confirm urgent request' });
  }
});

router.get('/urgent-status', authMiddleware, async (req, res) => {
  try {
    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const { data, error } = await supabase
      .from('urgent_alerts')
      .select(
        'id, symptom_text, matched_pattern, status, callback_phone, qa_answers, acknowledged, assigned_doctor_id, assigned_at, created_at, doctors:assigned_doctor_id(id, specialization, users(full_name))'
      )
      .eq('patient_id', patient.id)
      .order('created_at', { ascending: false })
      .limit(5);

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const alerts = (data || []).map((a) => ({
      ...a,
      assigned_doctor: a.doctors
        ? {
            id: a.doctors.id,
            specialization: a.doctors.specialization,
            full_name: a.doctors.users?.full_name || null,
          }
        : null,
    }));

    return res.json({
      latest_alert: alerts[0] || null,
      alerts,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch urgent status' });
  }
});

module.exports = router;
