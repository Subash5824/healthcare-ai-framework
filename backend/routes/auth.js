const crypto = require('crypto');
const express = require('express');
const { supabase, supabaseAuth } = require('../config/supabase');
const { sendEmail, logNotification } = require('../services/mailer');

const router = express.Router();
const ALLOWED_ROLES = new Set(['patient', 'doctor', 'admin']);
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const otpStore = new Map();

router.post('/register', async (req, res) => {
  try {
    const {
      email,
      password,
      full_name,
      role,
      age,
      gender,
      medical_history,
      specialization,
      contact,
      available_slots,
    } = req.body || {};

    if (!email || !password || !role) {
      return res.status(400).json({ error: 'email, password, and role are required' });
    }
    if (!ALLOWED_ROLES.has(role)) {
      return res.status(400).json({ error: 'role must be patient, doctor, or admin' });
    }

    const { data, error } = await supabaseAuth.auth.signUp({
      email,
      password,
    });

    if (error || !data?.user) {
      return res.status(400).json({ error: error?.message || 'Registration failed' });
    }

    const userId = data.user.id;

    const { error: userInsertError } = await supabase.from('users').insert({
      id: userId,
      email,
      full_name: full_name || null,
      role,
    });

    if (userInsertError) {
      return res.status(400).json({ error: userInsertError.message });
    }

    if (role === 'patient') {
      const { error: patientError } = await supabase.from('patients').insert({
        user_id: userId,
        age: age !== undefined ? age : null,
        gender: gender || null,
        medical_history: medical_history || null,
      });
      if (patientError) {
        return res.status(400).json({ error: patientError.message });
      }
    } else if (role === 'doctor') {
      const { error: doctorError } = await supabase.from('doctors').insert({
        user_id: userId,
        specialization: specialization || 'General Medicine',
        contact: contact || null,
        available_slots: Array.isArray(available_slots) ? available_slots : [],
      });
      if (doctorError) {
        return res.status(400).json({ error: doctorError.message });
      }
    }

    if (data.session) {
      return res.status(201).json({
        ok: true,
        user_id: userId,
        token: data.session.access_token,
      });
    }

    return res.status(201).json({ ok: true, user_id: userId });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const { data, error } = await supabaseAuth.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.session || !data?.user) {
      return res.status(401).json({ error: error?.message || 'Invalid credentials' });
    }

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('id, email, full_name, role, created_at')
      .eq('id', data.user.id)
      .single();

    if (profileError || !profile) {
      return res.status(403).json({ error: 'User profile not found' });
    }

    if (profile.role === 'patient') {
      try {
        const { data: patient } = await supabase
          .from('patients')
          .select('id')
          .eq('user_id', profile.id)
          .single();

        if (patient?.id) {
          const now = new Date();
          const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

          const { data: upcomingAppointments } = await supabase
            .from('appointments')
            .select('id, slot_time, doctor_id')
            .eq('patient_id', patient.id)
            .eq('reminder_sent', false)
            .neq('status', 'cancelled')
            .gte('slot_time', now.toISOString())
            .lte('slot_time', in24Hours.toISOString());

          for (const appt of upcomingAppointments || []) {
            const subject = 'Appointment Reminder';
            const body = `Reminder: You have an upcoming appointment scheduled for ${appt.slot_time}.`;
            const status = await sendEmail(profile.email, subject, body);
            await logNotification({
              recipient_user_id: profile.id,
              channel: 'email',
              subject,
              body,
              status,
            });
            await supabase
              .from('appointments')
              .update({ reminder_sent: true })
              .eq('id', appt.id);
          }
        }
      } catch (remErr) {
        console.error('Login reminder check error:', remErr.message);
      }
    }

    return res.json({
      token: data.session.access_token,
      user: profile,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

router.post('/send-otp', async (req, res) => {
  try {
    const { email, full_name } = req.body || {};
    if (!email || !String(email).trim()) {
      return res.status(400).json({ error: 'email is required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const code = String(crypto.randomInt(100000, 1000000));

    otpStore.set(normalizedEmail, {
      code,
      expiresAt: Date.now() + OTP_EXPIRY_MS,
      full_name: full_name || null,
    });

    try {
      await sendEmail(
        normalizedEmail,
        'SymptoCare AI Verification Code',
        `Your code is ${code}. Expires in 10 minutes.`
      );
    } catch (mailErr) {
      console.error('send-otp email error:', mailErr.message);
    }

    return res.json({
      ok: true,
      otp_required: true,
      expires_in_minutes: 10,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to send OTP' });
  }
});

router.post('/verify-otp', async (req, res) => {
  try {
    const { email, code, password, full_name, age, gender } = req.body || {};
    if (!email || !code || !password) {
      return res.status(400).json({ error: 'email, code, and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const entry = otpStore.get(normalizedEmail);

    if (!entry || entry.expiresAt < Date.now() || String(entry.code) !== String(code).trim()) {
      if (entry && entry.expiresAt < Date.now()) {
        otpStore.delete(normalizedEmail);
      }
      return res.status(400).json({ error: 'Invalid or expired code' });
    }

    otpStore.delete(normalizedEmail);

    const { data, error } = await supabaseAuth.auth.signUp({
      email: normalizedEmail,
      password,
    });

    if (error || !data?.user) {
      return res.status(400).json({ error: error?.message || 'Registration failed' });
    }

    const userId = data.user.id;

    const { error: userErr } = await supabase.from('users').insert({
      id: userId,
      email: normalizedEmail,
      full_name: full_name || entry.full_name || null,
      role: 'patient',
    });
    if (userErr) {
      return res.status(400).json({ error: userErr.message });
    }

    const { error: patErr } = await supabase.from('patients').insert({
      user_id: userId,
      age: age !== undefined ? age : null,
      gender: gender || null,
    });
    if (patErr) {
      return res.status(400).json({ error: patErr.message });
    }

    return res.status(201).json({
      ok: true,
      user_id: userId,
      token: data.session?.access_token || null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'OTP verification failed' });
  }
});

module.exports = router;
