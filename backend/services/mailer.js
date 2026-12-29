const nodemailer = require('nodemailer');
const twilio = require('twilio');
const { supabase } = require('../config/supabase');

const EMAIL_USER = (process.env.EMAIL_USER || '').trim();
const EMAIL_PASS = (process.env.EMAIL_PASS || '').trim();

const TWILIO_SID = (process.env.TWILIO_SID || '').trim();
const TWILIO_TOKEN = (process.env.TWILIO_TOKEN || '').trim();
const TWILIO_FROM = (process.env.TWILIO_FROM || '').trim();

const transporter =
  EMAIL_USER && EMAIL_PASS
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: EMAIL_USER,
          pass: EMAIL_PASS,
        },
      })
    : null;

const twilioClient =
  TWILIO_SID && TWILIO_TOKEN && TWILIO_FROM ? twilio(TWILIO_SID, TWILIO_TOKEN) : null;

function looksLikePhoneNumber(value) {
  if (!value) return false;
  const trimmed = String(value).trim();
  return /^\+?[0-9\s\-()]{7,20}$/.test(trimmed);
}

async function logNotification({ recipient_user_id, channel, subject, body, status }) {
  try {
    await supabase.from('notifications').insert({
      recipient_user_id,
      channel,
      subject,
      body,
      status,
      sent_at: status === 'sent' ? new Date().toISOString() : null,
    });
  } catch (err) {
    console.error('Failed to insert notification row:', err.message);
  }
}

async function sendEmail(to, subject, body) {
  try {
    if (!transporter || !to) {
      return 'skipped';
    }
    await transporter.sendMail({
      from: EMAIL_USER,
      to,
      subject,
      text: body,
    });
    return 'sent';
  } catch (err) {
    console.error('sendEmail error:', err.message);
    return 'failed';
  }
}

async function sendSMS(to, body) {
  try {
    if (!twilioClient || !to) {
      return 'skipped';
    }
    await twilioClient.messages.create({
      from: TWILIO_FROM,
      to,
      body,
    });
    return 'sent';
  } catch (err) {
    console.error('sendSMS error:', err.message);
    return 'failed';
  }
}

async function notifyUrgentAlert(alert_id) {
  try {
    const { data: alert, error: alertErr } = await supabase
      .from('urgent_alerts')
      .select('id, patient_id, symptom_text, matched_pattern')
      .eq('id', alert_id)
      .single();

    if (alertErr || !alert) {
      return { ok: false, status: 'alert_not_found' };
    }

    const { data: patient } = await supabase
      .from('patients')
      .select('id, user_id')
      .eq('id', alert.patient_id)
      .single();

    let patientName = 'Unknown Patient';
    let patientEmail = '';
    if (patient?.user_id) {
      const { data: patientUser } = await supabase
        .from('users')
        .select('full_name, email')
        .eq('id', patient.user_id)
        .single();
      if (patientUser) {
        patientName = patientUser.full_name || patientUser.email || patientName;
        patientEmail = patientUser.email || '';
      }
    }

    const { data: staffUsers } = await supabase
      .from('users')
      .select('id, email, full_name, role')
      .in('role', ['doctor', 'admin']);

    const { data: doctorProfiles } = await supabase
      .from('doctors')
      .select('user_id, contact');

    const contactByUserId = new Map(
      (doctorProfiles || []).map((doc) => [doc.user_id, doc.contact])
    );

    const subject = 'URGENT PATIENT ALERT';
    const body =
      `Urgent symptom alert detected.\n` +
      `Patient: ${patientName}${patientEmail ? ` (${patientEmail})` : ''}\n` +
      `Matched Pattern: ${alert.matched_pattern}\n` +
      `Symptom Text: ${alert.symptom_text}`;

    const statuses = [];

    for (const staff of staffUsers || []) {
      const emailStatus = await sendEmail(staff.email, subject, body);
      statuses.push(`email:${emailStatus}`);
      await logNotification({
        recipient_user_id: staff.id,
        channel: 'email',
        subject,
        body,
        status: emailStatus,
      });

      if (staff.role === 'doctor') {
        const contact = contactByUserId.get(staff.id);
        if (looksLikePhoneNumber(contact)) {
          const smsStatus = await sendSMS(contact, body);
          statuses.push(`sms:${smsStatus}`);
          await logNotification({
            recipient_user_id: staff.id,
            channel: 'sms',
            subject,
            body,
            status: smsStatus,
          });
        }
      }
    }

    const summaryStatus = statuses.length > 0 ? [...new Set(statuses)].join(',') : 'skipped';

    await supabase
      .from('urgent_alerts')
      .update({ notification_status: summaryStatus })
      .eq('id', alert_id);

    return { ok: true, notification_status: summaryStatus };
  } catch (err) {
    console.error('notifyUrgentAlert error:', err.message);
    return { ok: false, status: 'failed' };
  }
}

module.exports = {
  sendEmail,
  sendSMS,
  notifyUrgentAlert,
  logNotification,
};
