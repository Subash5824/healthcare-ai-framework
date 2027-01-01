import React, { useEffect, useState } from 'react';
import api from '../api';
import AdminLayout from '../components/AdminLayout';
import Badge from '../components/Badge';
import { formatDateTime, getErrorMessage } from '../utils/booking';

const SEVERITY_BADGE = {
  high: 'red',
  medium: 'amber',
  low: 'blue',
};

export default function AdminRuleStudio() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Add Rule state
  const [pattern, setPattern] = useState('');
  const [severity, setSeverity] = useState('high');
  const [adding, setAdding] = useState(false);

  // Simulator state
  const [simText, setSimText] = useState('');
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState(null);
  const [simError, setSimError] = useState('');

  const loadRules = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/rules');
      setRules(res.data?.rules || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load screening rules.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  const handleAddRule = async (e) => {
    e.preventDefault();
    if (!pattern.trim()) return;
    setAdding(true);
    setError('');
    setNotice('');
    try {
      await api.post('/admin/rules', {
        pattern: pattern.trim(),
        severity,
      });
      setPattern('');
      setSeverity('high');
      setNotice('New urgent screening rule added.');
      await loadRules();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to add rule.'));
    } finally {
      setAdding(false);
    }
  };

  const handleToggleRule = async (rule) => {
    setError('');
    setNotice('');
    try {
      await api.put(`/admin/rules/${rule.id}`, { active: !rule.active });
      setNotice(`Rule "${rule.pattern}" ${!rule.active ? 'enabled' : 'disabled'}.`);
      await loadRules();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to update rule state.'));
    }
  };

  const handleDeleteRule = async (rule) => {
    setError('');
    setNotice('');
    try {
      await api.delete(`/admin/rules/${rule.id}`);
      setNotice(`Rule "${rule.pattern}" deleted.`);
      await loadRules();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to delete rule.'));
    }
  };

  const handleSimulate = async (e) => {
    e.preventDefault();
    if (!simText.trim()) return;
    setSimLoading(true);
    setSimError('');
    try {
      const res = await api.post('/admin/test-rule', { text: simText.trim() });
      setSimResult(res.data);
    } catch (err) {
      setSimError(getErrorMessage(err, 'Rule simulation failed.'));
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <AdminLayout
      title="Rule Studio &amp; Urgent Screening"
      subtitle="Manage Supabase database urgent patterns and test negation-aware rule matching live"
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="admin-studio-grid">
        {/* Left: Add Rule + Rules Table */}
        <div className="admin-studio-main">
          <section className="card admin-section">
            <h2>Add New Urgent Pattern</h2>
            <p className="card-sub">
              Patterns added here are stored in Supabase `rules` and evaluated immediately by FastAPI.
            </p>
            <form onSubmit={handleAddRule} className="add-rule-form">
              <input
                type="text"
                className="form-input"
                placeholder="e.g. blurred vision, sudden fainting"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                required
              />
              <select
                className="form-input rule-severity-select"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                aria-label="Rule severity"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <button type="submit" className="btn btn-primary" disabled={adding}>
                {adding ? 'Adding...' : '+ Add Rule'}
              </button>
            </form>
          </section>

          <section className="card">
            <div className="card-header-row">
              <div>
                <h2>Configured Screening Rules ({rules.length})</h2>
                <p className="card-sub">Toggle rules active/inactive or remove obsolete patterns</p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={loadRules}
                disabled={loading}
              >
                Refresh
              </button>
            </div>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pattern</th>
                    <th>Severity</th>
                    <th>Active</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && rules.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="table-empty">
                        Loading rules...
                      </td>
                    </tr>
                  ) : rules.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="table-empty">
                        No screening rules configured yet.
                      </td>
                    </tr>
                  ) : (
                    rules.map((rule) => (
                      <tr key={rule.id}>
                        <td>
                          <span className="table-primary-text">{rule.pattern}</span>
                        </td>
                        <td>
                          <Badge variant={SEVERITY_BADGE[rule.severity] || 'neutral'}>
                            {rule.severity || 'high'}
                          </Badge>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`rule-toggle-btn ${rule.active ? 'is-on' : 'is-off'}`}
                            onClick={() => handleToggleRule(rule)}
                            aria-pressed={Boolean(rule.active)}
                          >
                            <span className="rule-toggle-knob" />
                            <span>{rule.active ? 'Active' : 'Inactive'}</span>
                          </button>
                        </td>
                        <td>{formatDateTime(rule.created_at)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => handleDeleteRule(rule)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right: Rule Simulator */}
        <aside className="card admin-simulator-card">
          <h2>Live Rule Simulator</h2>
          <p className="card-sub">
            Test patient symptom phrasing against active rules and negation detection (up to 3
            preceding words).
          </p>

          <form onSubmit={handleSimulate} className="simulator-form">
            <div className="form-group">
              <label className="form-label" htmlFor="sim-input">
                Sample Symptom Text
              </label>
              <textarea
                id="sim-input"
                className="form-input simulator-textarea"
                rows={4}
                placeholder='Try "I have chest pain" or "I have no chest pain"'
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                required
              />
            </div>

            <div className="simulator-presets">
              <button
                type="button"
                className="chip-btn"
                onClick={() => setSimText('I have chest pain')}
              >
                &ldquo;I have chest pain&rdquo;
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => setSimText('I have no chest pain')}
              >
                &ldquo;I have no chest pain&rdquo;
              </button>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={simLoading}>
              {simLoading ? 'Testing Rule Engine...' : 'Test'}
            </button>
          </form>

          {simError && <div className="alert alert-error" style={{ marginTop: 14 }}>{simError}</div>}

          {simResult && (
            <div
              className={`sim-result-box ${simResult.urgent ? 'is-urgent' : 'is-safe'}`}
              style={{ marginTop: 16 }}
            >
              <div className="sim-result-header">
                <strong>Result:</strong>
                <Badge variant={simResult.urgent ? 'red' : 'green'}>
                  {simResult.urgent ? 'URGENT = TRUE' : 'URGENT = FALSE'}
                </Badge>
              </div>
              <div className="sim-result-detail">
                <span>Matched Pattern:</span>
                <strong>{simResult.matched_pattern || 'None'}</strong>
              </div>
              <div className="sim-result-detail">
                <span>Negated Matches:</span>
                {Array.isArray(simResult.negated_matches) && simResult.negated_matches.length > 0 ? (
                  <div className="negated-chip-row">
                    {simResult.negated_matches.map((item, idx) => (
                      <Badge key={idx} variant="amber">
                        {typeof item === 'string'
                          ? item
                          : `${item.pattern} (negated: ${String(item.negated)})`}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <span className="text-muted-sm">None</span>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </AdminLayout>
  );
}
