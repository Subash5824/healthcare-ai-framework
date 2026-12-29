const ESCALATION_WINDOW_MS = 5 * 60 * 1000;

function withEscalatedFlag(alerts) {
  const now = Date.now();
  return (alerts || []).map((alert) => {
    const createdMs = alert.created_at ? new Date(alert.created_at).getTime() : now;
    const escalated = !alert.acknowledged && now - createdMs > ESCALATION_WINDOW_MS;
    return {
      ...alert,
      escalated,
    };
  });
}

module.exports = { withEscalatedFlag };
