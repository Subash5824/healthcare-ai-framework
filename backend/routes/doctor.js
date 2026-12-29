const express = require('express');
const { supabase } = require('../config/supabase');
const authMiddleware = require('../middleware/auth');
const { logTimeline } = require('../services/timeline');
const { withEscalatedFlag } = require('../helpers/alerts');

const router = express.Router();

async function getDoctorByUserId(userId) {
  const { data } = await supabase
    .from('doctors')
    .select('id, user_id, specialization, contact, available_slots')
    .eq('user_id', userId)
    .single();
  return data || null;
}

router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('doctors')
      .select('id, user_id, specialization, contact, available_slots, created_at, users(full_name, email)')
      .eq('user_id', req.user.id)
      .single();

    if (error || !data) {
      return res.status(403).json({ error: 'Doctor profile not found' });
    }

    return res.json({ doctor: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch doctor profile' });
  }
});

router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const doctor = await getDoctorByUserId(req.user.id);
    if (!doctor) {
      return res.status(403).json({ error: 'Doctor profile not found' });
    }

    const { full_name, specialization, contact } = req.body || {};

    if (full_name !== undefined) {
      const { error: userErr } = await supabase
        .from('users')
        .update({ full_name })
        .eq('id', req.user.id);
      if (userErr) {
        return res.status(400).json({ error: userErr.message });
      }
    }

    const doctorUpdates = {};
    if (specialization !== undefined) doctorUpdates.specialization = specialization;
    if (contact !== undefined) doctorUpdates.contact = contact;

    if (Object.keys(doctorUpdates).length > 0) {
      const { error: docErr } = await supabase
        .from('doctors')
        .update(doctorUpdates)
        .eq('user_id', req.user.id);
      if (docErr) {
        return res.status(400).json({ error: docErr.message });
      }
    }

    const { data: updated, error: fetchErr } = await supabase
      .from('doctors')
      .select('id, user_id, specialization, contact, available_slots, created_at, users(full_name, email)')
      .eq('user_id', req.user.id)
      .single();

    if (fetchErr || !updated) {
      return res.status(500).json({ error: fetchErr?.message || 'Failed to load updated doctor profile' });
    }

    return res.json({ doctor: updated, full_name: updated.users?.full_name || null });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update doctor profile' });
  }
});

router.put('/availability', authMiddleware, async (req, res) => {
  try {
    const { available_slots } = req.body || {};
    if (!Array.isArray(available_slots)) {
      return res.status(400).json({ error: 'available_slots must be an array of ISO timestamps' });
    }

    const doctor = await getDoctorByUserId(req.user.id);
    if (!doctor) {
      return res.status(403).json({ error: 'Doctor profile not found' });
    }

    const { data, error } = await supabase
      .from('doctors')
      .update({ available_slots })
      .eq('user_id', req.user.id)
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.json({ doctor: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update availability' });
  }
});

router.post('/consultation', authMiddleware, async (req, res) => {
  try {
    const { appointment_id, notes, prescription, follow_up } = req.body || {};
    if (!appointment_id) {
      return res.status(400).json({ error: 'appointment_id is required' });
    }

    const doctor = await getDoctorByUserId(req.user.id);
    if (!doctor) {
      return res.status(403).json({ error: 'Doctor profile not found' });
    }

    const { data: appointment, error: apptErr } = await supabase
      .from('appointments')
      .select('id, patient_id, doctor_id')
      .eq('id', appointment_id)
      .single();

    if (apptErr || !appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const { data: consultation, error: consErr } = await supabase
      .from('consultations')
      .insert({
        appointment_id,
        doctor_id: doctor.id,
        notes: notes || null,
        prescription: prescription || null,
        follow_up: follow_up || null,
      })
      .select('*')
      .single();

    if (consErr) {
      return res.status(400).json({ error: consErr.message });
    }

    await supabase
      .from('appointments')
      .update({ status: 'completed' })
      .eq('id', appointment_id);

    await logTimeline(appointment.patient_id, 'consultation_completed', {
      appointment_id,
      notes: notes || null,
    });

    return res.status(201).json({ consultation });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create consultation' });
  }
});

router.get('/alerts', authMiddleware, async (req, res) => {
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

router.get('/patient/:id', authMiddleware, async (req, res) => {
  try {
    const patientId = req.params.id;
    const doctor = await getDoctorByUserId(req.user.id);
    if (!doctor) {
      return res.status(403).json({ error: 'Doctor profile not found' });
    }

    const { data: patient, error: patientErr } = await supabase
      .from('patients')
      .select('id, user_id, age, gender, medical_history, created_at, users(full_name, email)')
      .eq('id', patientId)
      .single();

    if (patientErr || !patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const [apptRes, timelineRes, alertsRes] = await Promise.all([
      supabase
        .from('appointments')
        .select('*')
        .eq('patient_id', patientId)
        .order('slot_time', { ascending: false }),
      supabase
        .from('health_timeline')
        .select('*')
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('urgent_alerts')
        .select('*')
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false }),
    ]);

    const appointments = apptRes.data || [];
    const appointmentIds = appointments.map((a) => a.id);

    let consultations = [];
    if (appointmentIds.length > 0) {
      const { data: consData } = await supabase
        .from('consultations')
        .select('*')
        .eq('doctor_id', doctor.id)
        .in('appointment_id', appointmentIds)
        .order('created_at', { ascending: false });
      consultations = consData || [];
    }

    return res.json({
      patient,
      appointments,
      consultations,
      timeline: timelineRes.data || [],
      alerts: withEscalatedFlag(alertsRes.data || []),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch patient record' });
  }
});

module.exports = router;
