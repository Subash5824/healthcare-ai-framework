const express = require('express');
const axios = require('axios');
const { supabase } = require('../config/supabase');
const authMiddleware = require('../middleware/auth');
const { logTimeline } = require('../services/timeline');
const { notifyUrgentAlert } = require('../services/mailer');

const router = express.Router();
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

router.post('/chat', authMiddleware, async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: 'Symptom text is required' });
    }

    const { data: patient, error: patientErr } = await supabase
      .from('patients')
      .select('id')
      .eq('user_id', req.user.id)
      .single();

    if (patientErr || !patient) {
      return res.status(403).json({ error: 'Patient profile not found' });
    }

    const patient_id = patient.id;
    const aiRes = await axios.post(`${AI_SERVICE_URL}/agent/run`, { text, patient_id });
    const agentData = aiRes.data;

    if (agentData.decision === 'urgent') {
      const urgentStep = (agentData.trace || []).find((t) => t.step === 'urgent_screening');
      const matched_pattern =
        urgentStep?.output?.matched_pattern || agentData.matched_pattern || null;

      const { data: alertRow } = await supabase
        .from('urgent_alerts')
        .insert({
          patient_id,
          symptom_text: text,
          matched_pattern,
        })
        .select('id')
        .single();

      await logTimeline(patient_id, 'urgent_alert', { matched_pattern });

      if (alertRow?.id) {
        try {
          await notifyUrgentAlert(alertRow.id);
        } catch (notifyErr) {
          console.error('notifyUrgentAlert error:', notifyErr.message);
        }
      }

      return res.json(agentData);
    }

    await logTimeline(patient_id, 'agent_recommendation', {
      decision: agentData.decision,
      specialty: agentData.final_specialty,
      confidence: agentData.confidence,
    });

    return res.json(agentData);
  } catch (err) {
    const status = err.response?.status || 500;
    const message = err.response?.data?.detail || err.message || 'Agent request failed';
    return res.status(status).json({ error: message });
  }
});

module.exports = router;
