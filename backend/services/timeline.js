const { supabase } = require('../config/supabase');

async function logTimeline(patient_id, event_type, event_data = {}) {
  const { error } = await supabase.from('health_timeline').insert({
    patient_id,
    event_type,
    event_data,
  });

  if (error) {
    console.error('Failed to log health timeline event:', error.message);
  }
}

module.exports = { logTimeline };
