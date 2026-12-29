const express = require('express');
const axios = require('axios');
const { supabase } = require('../config/supabase');
const authMiddleware = require('../middleware/auth');
const { logTimeline } = require('../services/timeline');
const { notifyUrgentAlert } = require('../services/mailer');

const router = express.Router();
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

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
    const { text } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: 'Symptom text is required' });
    }

    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const urgentRes = await axios.post(`${AI_SERVICE_URL}/urgent-check`, { text });
    const urgentData = urgentRes.data;

    if (urgentData.urgent) {
      const { error: logErr } = await supabase.from('symptom_logs').insert({
        patient_id: patient.id,
        raw_text: text,
        is_urgent: true,
      });
      if (logErr) {
        return res.status(500).json({ error: logErr.message });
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

    return res.json({
      urgent: false,
      ...predictData,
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

router.get('/timeline', authMiddleware, async (req, res) => {
  try {
    const patient = await getPatientByUserId(req.user.id);
    if (!patient) {
      return res.status(403).json({ error: 'Patient profile not found for user' });
    }

    const { data, error } = await supabase
      .from('health_timeline')
      .select('id, patient_id, event_type, event_data, created_at')
      .eq('patient_id', patient.id)
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.json({ patient_id: patient.id, timeline: data || [] });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch timeline' });
  }
});

module.exports = router;
