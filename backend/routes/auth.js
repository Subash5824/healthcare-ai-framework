const express = require('express');
const { supabase, supabaseAuth } = require('../supabase');

const router = express.Router();
const ALLOWED_ROLES = new Set(['patient', 'doctor', 'admin']);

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

    return res.json({
      token: data.session.access_token,
      user: profile,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

module.exports = router;
