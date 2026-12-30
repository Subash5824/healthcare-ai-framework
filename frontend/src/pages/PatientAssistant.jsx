import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import Badge from '../components/Badge';
import { AlertTriangleIcon, BotIcon } from '../components/Icons';
import PatientLayout from '../components/PatientLayout';
import { getErrorMessage } from '../utils/booking';

export default function PatientAssistant() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState([]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setError('');
    setInput('');
    const userMsg = {
      id: `${Date.now()}-user`,
      sender: 'user',
      text,
      time: new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await api.post('/agent/chat', { text });
      const agentMsg = {
        id: `${Date.now()}-agent`,
        sender: 'agent',
        data: res.data,
      };
      setMessages((prev) => [...prev, agentMsg]);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to reach AI Coordinator Agent'));
    } finally {
      setLoading(false);
    }
  };

  const formatTraceOutput = (stepObj) => {
    const out = stepObj.output || {};
    if (stepObj.step === 'input_received') return 'Received and validated symptom text';
    if (stepObj.step === 'urgent_screening') {
      return out.urgent
        ? `Urgent red-flag matched: ${out.matched_pattern}`
        : `No immediate red-flag emergency override matched${
            out.negated_matches?.length
              ? ` (${out.negated_matches.map((m) => m.pattern).join(', ')} negated)`
              : ''
          }`;
    }
    if (stepObj.step === 'specialty_prediction') {
      return `Matched ${out.final_specialty} (${Math.round((out.confidence || 0) * 100)}% confidence)`;
    }
    if (stepObj.step === 'routing_decision') {
      return `Decision: ${out.decision} → ${out.final_specialty}`;
    }
    return JSON.stringify(out);
  };

  return (
    <PatientLayout
      title="AI Assistant"
      subtitle="Chat with the triage agent and inspect its decision steps"
    >
      <div className="card chat-card">
        <div className="chat-messages">
          {messages.length === 0 && (
            <div style={{ textAlign: 'center', color: '#64748b', padding: '48px 16px', fontSize: 14 }}>
              Describe your symptoms below to start a deterministic AI triage session with a full
              step-by-step decision trace.
            </div>
          )}

          {messages.map((msg) => {
            if (msg.sender === 'user') {
              return (
                <div key={msg.id} style={{ alignSelf: 'flex-end', maxWidth: '75%' }}>
                  <div className="chat-bubble-user" style={{ maxWidth: '100%' }}>
                    {msg.text}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', textAlign: 'right', marginTop: 4 }}>
                    {msg.time}
                  </div>
                </div>
              );
            }

            const d = msg.data || {};
            const isUrgent = d.decision === 'urgent';

            return (
              <div key={msg.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: '#e6f7f4',
                    color: '#0f766e',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <BotIcon />
                </div>

                <div className="chat-bubble-agent">
                  <div style={{ fontSize: 12.5, color: '#64748b', marginBottom: 8 }}>
                    SymptoCare AI Agent
                  </div>

                  {isUrgent ? (
                    <div className="banner-red" style={{ marginTop: 0 }}>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>
                        Urgent Screening Triggered: {d.matched_pattern}
                      </div>
                      <p style={{ margin: '0 0 10px', fontSize: 13.5 }}>
                        Critical red-flag symptom pattern matched. Please seek immediate emergency
                        medical care.
                      </p>
                      <a href="tel:108" className="btn-emergency">
                        <AlertTriangleIcon />
                        <span>Emergency? Call 108</span>
                      </a>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 16 }}>
                          Recommended Specialty: {d.final_specialty}
                        </strong>
                        <Badge variant="green">
                          {((d.confidence || 0) * 100).toFixed(1)}% confidence
                        </Badge>
                      </div>

                      {d.keywords?.length > 0 && (
                        <div className="chip-row" style={{ alignItems: 'center' }}>
                          <span style={{ fontSize: 13, color: '#64748b' }}>
                            Keywords identified:
                          </span>
                          {d.keywords.map((kw) => (
                            <Badge key={kw} variant="teal">
                              {kw}
                            </Badge>
                          ))}
                        </div>
                      )}

                      <p style={{ fontSize: 13.5, color: '#334155', margin: '10px 0 0' }}>
                        Based on the symptoms described, <strong>{d.final_specialty}</strong> is
                        recommended ({d.decision}).
                      </p>
                    </>
                  )}

                  {Array.isArray(d.trace) && d.trace.length > 0 && (
                    <div className="trace-box">
                      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                        ▾ Decision Trace ({d.trace.length} Steps)
                      </div>
                      {d.trace.map((stepObj, idx) => (
                        <div key={`${stepObj.step}-${idx}`} className="trace-step">
                          <span style={{ color: '#0f766e', fontWeight: 700 }}>✓</span>
                          <div>
                            <strong>
                              Step {idx + 1}: {stepObj.step}
                            </strong>
                            {stepObj.tool ? ` [${stepObj.tool}]` : ''} — {formatTraceOutput(stepObj)}
                          </div>
                        </div>
                      ))}

                      {!isUrgent && d.final_specialty && (
                        <div style={{ borderTop: '1px solid #e2e8f0', marginTop: 10, paddingTop: 10 }}>
                          <button
                            type="button"
                            className="auth-link-btn"
                            style={{ fontSize: 13.5 }}
                            onClick={() => {
                              sessionStorage.setItem('matched_specialty', d.final_specialty);
                              navigate('/patient/doctors');
                            }}
                          >
                            Book Specialist Doctor →
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {error && <div className="error-inline">{error}</div>}

        <form onSubmit={handleSend} className="chat-input-bar">
          <input
            type="text"
            className="input"
            placeholder="Tell me your symptoms..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button type="submit" className="btn btn-primary" disabled={loading || !input.trim()}>
            {loading ? 'Thinking...' : 'Ask Agent →'}
          </button>
        </form>
      </div>
    </PatientLayout>
  );
}
