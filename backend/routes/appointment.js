const express = require('express');
const { supabase } = require('../config/supabase');
const authMiddleware = require('../middleware/auth');
const { logTimeline } = require('../services/timeline');
const { sendEmail, logNotification } = require('../services/mailer');

const router = express.Router();

async function getPatientIdForUser(userId) {
  const { data } = await supabase
    .from('patients')
    .select('id')
    .eq('user_id', userId)
    .single();
  return data?.id || null;
}

async function getDoctorIdForUser(userId) {
  const { data } = await supabase
    .from('doctors')
    .select('id')
    .eq('user_id', userId)
    .single();
  return data?.id || null;
}

router.post('/book', authMiddleware, async (req, res) => {
  try {
    const { doctor_id, slot_time } = req.body || {};
    if (!doctor_id || !slot_time) {
      return res.status(400).json({ error: 'doctor_id and slot_time are required' });
    }

    const patient_id = await getPatientIdForUser(req.user.id);
    if (!patient_id) {
      return res.status(403).json({ error: 'Only patients can book appointments' });
    }

    const { data, error } = await supabase
      .from('appointments')
      .insert({
        patient_id,
        doctor_id,
        slot_time,
        status: 'booked',
      })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        return res.status(400).json({ error: 'slot already booked' });
      }
      return res.status(400).json({ error: error.message });
    }

    await logTimeline(patient_id, 'appointment_booked', {
      appointment_id: data.id,
      doctor_id,
      slot_time,
    });

    try {
      const [{ data: doctorInfo }, { data: patientInfo }] = await Promise.all([
        supabase
          .from('doctors')
          .select('specialization, users(full_name, email)')
          .eq('id', doctor_id)
          .single(),
        supabase
          .from('patients')
          .select('users(full_name, email)')
          .eq('id', patient_id)
          .single(),
      ]);

      const patientEmail = patientInfo?.users?.email || req.user.email;
      const rawDoctorName = doctorInfo?.users?.full_name || 'Assigned Doctor';
      const doctorName = rawDoctorName.replace(/^Dr\.?\s+/i, '');
      const specialization = doctorInfo?.specialization || 'General Medicine';
      const subject = 'Appointment Confirmed';
      const body = `Your appointment with Dr. ${doctorName} (${specialization}) is confirmed for ${slot_time}.`;

      const status = await sendEmail(patientEmail, subject, body);
      await logNotification({
        recipient_user_id: req.user.id,
        channel: 'email',
        subject,
        body,
        status,
      });
    } catch (notifyErr) {
      console.error('Appointment confirmation email error:', notifyErr.message);
    }

    return res.status(201).json({ appointment: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to book appointment' });
  }
});

router.put('/:id/reschedule', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { slot_time } = req.body || {};
    if (!slot_time) {
      return res.status(400).json({ error: 'slot_time is required' });
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !existing) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const { data, error } = await supabase
      .from('appointments')
      .update({ slot_time, status: 'rescheduled' })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        return res.status(400).json({ error: 'slot already booked' });
      }
      return res.status(400).json({ error: error.message });
    }

    await logTimeline(existing.patient_id, 'appointment_rescheduled', {
      appointment_id: id,
      old_slot_time: existing.slot_time,
      new_slot_time: slot_time,
    });

    return res.json({ appointment: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to reschedule appointment' });
  }
});

router.put('/:id/cancel', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { data: existing, error: fetchErr } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !existing) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const { data, error } = await supabase
      .from('appointments')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    await logTimeline(existing.patient_id, 'appointment_cancelled', {
      appointment_id: id,
      slot_time: existing.slot_time,
    });

    return res.json({ appointment: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to cancel appointment' });
  }
});

router.get('/mine', authMiddleware, async (req, res) => {
  try {
    let query = supabase
      .from('appointments')
      .select('*')
      .order('slot_time', { ascending: true });

    if (req.user.role === 'patient') {
      const patient_id = await getPatientIdForUser(req.user.id);
      if (!patient_id) {
        return res.status(403).json({ error: 'Patient profile not found' });
      }
      query = query.eq('patient_id', patient_id);
    } else if (req.user.role === 'doctor') {
      const doctor_id = await getDoctorIdForUser(req.user.id);
      if (!doctor_id) {
        return res.status(403).json({ error: 'Doctor profile not found' });
      }
      query = query.eq('doctor_id', doctor_id);
    }

    const { data, error } = await query;
    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.json({ appointments: data || [] });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch appointments' });
  }
});

module.exports = router;
