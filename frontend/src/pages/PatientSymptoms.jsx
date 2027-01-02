import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import Badge from '../components/Badge';
import { AlertTriangleIcon, MicIcon, SpeakerIcon } from '../components/Icons';
import PatientLayout from '../components/PatientLayout';
import Stepper from '../components/Stepper';
import { getErrorMessage, speakText } from '../utils/booking';

const QUICK_SYMPTOMS = [
  { label: 'Chest Pain', phrase: 'chest pain' },
  { label: 'Difficulty Breathing', phrase: 'difficulty breathing' },
  { label: 'Severe Bleeding', phrase: 'severe bleeding' },
  { label: 'Fever', phrase: 'fever' },
  { label: 'Cough', phrase: 'cough' },
  { label: 'Headache', phrase: 'headache' },
  { label: 'Skin Rash', phrase: 'skin rash' },
  { label: 'Joint Pain', phrase: 'joint pain' },
  { label: 'Burning Urination', phrase: 'burning sensation while urinating' },
  { label: 'Dizziness', phrase: 'dizziness' },
];

const QA_QUESTIONS = [
  {
    key: 'severe_now',
    label: 'Is this symptom severe or distressing right now?',
  },
  {
    key: 'sudden_worsening',
    label: 'Did it start suddenly or get noticeably worse?',
  },
  {
    key: 'breathing_or_consciousness',
    label: 'Are you also experiencing breathlessness, dizziness, or faintness?',
  },
];

const INITIAL_QA = {
  severe_now: null,
  sudden_worsening: null,
  breathing_or_consciousness: null,
};

export default function PatientSymptoms() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [matchedDoctors, setMatchedDoctors] = useState([]);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  // Urgent Quick Verification Q&A state
  const [qaAnswers, setQaAnswers] = useState(INITIAL_QA);
  const [qaEvaluated, setQaEvaluated] = useState(false);
  const [qaScore, setQaScore] = useState(0);
  const [downgradedNotice, setDowngradedNotice] = useState('');
  const [callbackPhone, setCallbackPhone] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [confirmSuccess, setConfirmSuccess] = useState('');
  const [latestUrgentStatus, setLatestUrgentStatus] = useState(null);

  const loadLatestUrgentStatus = async () => {
    try {
      const res = await api.get('/patient/urgent-status');
      setLatestUrgentStatus(res.data?.latest_alert || null);
    } catch (_err) {
      // Ignore optional status banner fetch errors
    }
  };

  useEffect(() => {
    loadLatestUrgentStatus();
  }, []);

  const SpeechRecognitionCtor = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }, []);

  const speechSynthSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const appendSymptom = (phrase) => {
    setText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return `I have ${phrase}`;
      if (trimmed.toLowerCase().includes(phrase.toLowerCase())) return prev;
      return `${trimmed}, ${phrase}`;
    });
  };

  const toggleVoiceInput = () => {
    if (!SpeechRecognitionCtor) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setText((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const resetUrgentVerification = () => {
    setQaAnswers(INITIAL_QA);
    setQaEvaluated(false);
    setQaScore(0);
    setDowngradedNotice('');
    setCallbackPhone('');
    setConfirmError('');
    setConfirmSuccess('');
  };

  const fetchMatchedDoctors = async (specialty) => {
    if (!specialty) return;
    sessionStorage.setItem('matched_specialty', specialty);
    const docRes = await api.get('/patient/doctors', {
      params: { specialization: specialty },
    });
    setMatchedDoctors(docRes.data?.doctors || []);
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setMatchedDoctors([]);
    resetUrgentVerification();

    if (!text.trim()) {
      setError('Please describe or tap your symptoms before submitting.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/patient/symptoms', {
        text: text.trim(),
        verify_first: true,
      });
      const data = res.data;
      setResult(data);

      if (!data.urgent && data.final_specialty) {
        await fetchMatchedDoctors(data.final_specialty);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to analyze symptoms'));
    } finally {
      setLoading(false);
    }
  };

  const allQaAnswered = QA_QUESTIONS.every((q) => qaAnswers[q.key] !== null);

  const handleVerifyQa = async () => {
    if (!allQaAnswered) return;
    const score = QA_QUESTIONS.filter((q) => qaAnswers[q.key] === true).length;
    setQaScore(score);
    setQaEvaluated(true);
    setConfirmError('');
    setConfirmSuccess('');

    if (score < 2) {
      setDowngradedNotice(
        `Direct urgent booking is not required (Verification score: ${score}/3). Matched specialist care for regular booking is shown below.`
      );
      setLoading(true);
      try {
        const res = await api.post('/patient/symptoms', {
          text: text.trim(),
          skip_urgent_screen: true,
        });
        const data = res.data;
        setResult(data);
        if (data.final_specialty) {
          await fetchMatchedDoctors(data.final_specialty);
        }
      } catch (err) {
        setError(getErrorMessage(err, 'Failed to match specialist after verification'));
      } finally {
        setLoading(false);
      }
    }
  };

  const handleSendUrgentRequest = async (e) => {
    e.preventDefault();
    setConfirmError('');
    setConfirmSuccess('');

    const cleanedDigits = callbackPhone.replace(/[\s\-()]/g, '').replace(/^\+91/, '');
    if (!/^\d{10}$/.test(cleanedDigits)) {
      setConfirmError('Please enter a valid 10-digit mobile number for admin/doctor callback.');
      return;
    }

    setConfirmBusy(true);
    try {
      await api.post('/patient/urgent-confirm', {
        symptom_text: text.trim(),
        matched_pattern: result?.matched_pattern || 'Urgent Symptom',
        qa_answers: qaAnswers,
        callback_phone: cleanedDigits,
      });
      await loadLatestUrgentStatus();
      setConfirmSuccess(
        'Urgent verification request sent to the hospital Admin team. An admin will review and assign an on-call doctor shortly.'
      );
    } catch (err) {
      setConfirmError(getErrorMessage(err, 'Unable to submit urgent request'));
    } finally {
      setConfirmBusy(false);
    }
  };

  const routingBadge = (routing) => {
    if (routing === 'normal') return { label: 'Normal Confidence', variant: 'green' };
    if (routing === 'low_confidence_warning') return { label: 'Low Confidence Warning', variant: 'amber' };
    return { label: 'General Medicine Fallback', variant: 'blue' };
  };

  return (
    <PatientLayout
      title="Symptom Checker"
      subtitle={result && !result.urgent ? 'Step 2: AI Specialist Match' : 'Step 1: Describe Symptoms'}
    >
      <Stepper activeStep={result && !result.urgent ? 2 : 1} />

      {latestUrgentStatus && (
        <div
          className={`card urgent-status-strip ${
            latestUrgentStatus.status === 'assigned'
              ? 'is-assigned'
              : latestUrgentStatus.status === 'non_urgent'
              ? 'is-non-urgent'
              : 'is-pending'
          }`}
          style={{ marginBottom: 18 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong>Latest Urgent Request:</strong>
                <Badge
                  variant={
                    latestUrgentStatus.status === 'assigned'
                      ? 'green'
                      : latestUrgentStatus.status === 'non_urgent'
                      ? 'neutral'
                      : 'amber'
                  }
                >
                  Status: {latestUrgentStatus.status || 'pending'}
                </Badge>
                <span>Pattern: {latestUrgentStatus.matched_pattern}</span>
              </div>
              <div style={{ fontSize: 13, color: '#475569', marginTop: 4 }}>
                {latestUrgentStatus.status === 'assigned' && latestUrgentStatus.assigned_doctor
                  ? `Assigned Doctor: ${latestUrgentStatus.assigned_doctor.full_name || 'Doctor'} (${latestUrgentStatus.assigned_doctor.specialization})`
                  : latestUrgentStatus.status === 'non_urgent'
                  ? 'Reviewed by Admin and marked non-urgent. You may book a regular appointment anytime.'
                  : 'Pending Admin verification review. Admin will call back or assign an on-call doctor.'}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={loadLatestUrgentStatus}
            >
              Refresh Status
            </button>
          </div>
        </div>
      )}

      <div className="grid-2">
        {/* Left: Quick Tap */}
        <div className="card">
          <h2 className="card-title">Quick Tap Common Symptoms</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Tap any symptom below to add it directly to your description:
          </p>

          <div className="symptom-tap-grid">
            {QUICK_SYMPTOMS.map((item) => (
              <button
                key={item.label}
                type="button"
                className="symptom-tap-btn"
                onClick={() => appendSymptom(item.phrase)}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Free-text description + voice + submit */}
        <div className="card">
          <h2 className="card-title">Describe what you are feeling in your own words:</h2>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, margin: '12px 0', flexWrap: 'wrap' }}>
            {SpeechRecognitionCtor ? (
              <button
                type="button"
                className={`btn btn-sm ${listening ? 'btn-primary' : 'btn-outline'}`}
                onClick={toggleVoiceInput}
              >
                <MicIcon />
                <span>{listening ? 'Listening... (Stop)' : 'Speak Symptoms (Voice Input)'}</span>
              </button>
            ) : (
              <span />
            )}

            {speechSynthSupported && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() =>
                  speakText(
                    text.trim() ||
                      'Please tap common symptoms or describe how you are feeling in your own words.'
                  )
                }
              >
                <SpeakerIcon />
                <span>Read Prompt Aloud</span>
              </button>
            )}
          </div>

          <form onSubmit={handleAnalyze}>
            <textarea
              className="textarea"
              placeholder="Example: I have had a fever and cough for 2 days, or I have no chest pain..."
              value={text}
              onChange={(e) => setText(e.target.value)}
            />

            {error && <div className="error-inline" style={{ marginTop: 12 }}>{error}</div>}

            <p style={{ fontSize: 12, color: '#64748b', margin: '10px 0 14px' }}>
              AI triage assistant for guidance only — not a definitive medical diagnosis.
            </p>

            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Analyzing Symptoms...' : 'Analyze Symptoms & Find Doctor →'}
            </button>
          </form>
        </div>
      </div>

      {downgradedNotice && (
        <div className="banner-amber" style={{ marginTop: 16 }}>
          <span>{downgradedNotice}</span>
        </div>
      )}

      {result && result.urgent && (
        <div className="card urgent-qa-card" style={{ marginTop: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
            <div>
              <Badge variant="red">Quick Urgent Verification Required</Badge>
              <h2 className="card-title" style={{ marginTop: 8 }}>
                Flagged Pattern: {result.matched_pattern}
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#475569' }}>
                Please answer these 3 quick safety questions so our Admin team can verify urgency
                before paging an on-call doctor.
              </p>
            </div>
            <a href="tel:108" className="btn-emergency">
              <AlertTriangleIcon />
              <span>Emergency? Call 108</span>
            </a>
          </div>

          <div className="qa-question-list">
            {QA_QUESTIONS.map((q, idx) => (
              <div key={q.key} className="qa-question-row">
                <span className="qa-question-text">
                  {idx + 1}. {q.label}
                </span>
                <div className="qa-toggle-group">
                  <button
                    type="button"
                    className={`filter-pill ${qaAnswers[q.key] === true ? 'is-active' : ''}`}
                    onClick={() => {
                      setQaAnswers((prev) => ({ ...prev, [q.key]: true }));
                      setQaEvaluated(false);
                    }}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${qaAnswers[q.key] === false ? 'is-active' : ''}`}
                    onClick={() => {
                      setQaAnswers((prev) => ({ ...prev, [q.key]: false }));
                      setQaEvaluated(false);
                    }}
                  >
                    No
                  </button>
                </div>
              </div>
            ))}
          </div>

          {!qaEvaluated && (
            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!allQaAnswered || loading}
                onClick={handleVerifyQa}
              >
                {allQaAnswered ? 'Submit Quick Verification →' : 'Answer All 3 Questions to Continue'}
              </button>
            </div>
          )}

          {qaEvaluated && qaScore >= 2 && (
            <div className="banner-red" style={{ marginTop: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
                    High-Urgency Confirmation (Score: {qaScore}/3)
                  </div>
                  <p style={{ margin: 0, fontSize: 14 }}>
                    For a life-threatening emergency, call 108 immediately. To request priority
                    hospital triage callback, enter your 10-digit mobile number below.
                  </p>
                </div>
                <a href="tel:108" className="btn-emergency">
                  <AlertTriangleIcon />
                  <span>Emergency? Call 108</span>
                </a>
              </div>

              {confirmError && (
                <div className="error-inline" style={{ marginTop: 12, marginBottom: 0 }}>
                  {confirmError}
                </div>
              )}

              {confirmSuccess ? (
                <div className="success-inline" style={{ marginTop: 12, marginBottom: 0 }}>
                  {confirmSuccess}
                </div>
              ) : (
                <form onSubmit={handleSendUrgentRequest} className="urgent-callback-form">
                  <input
                    type="tel"
                    className="input"
                    placeholder="Enter 10-digit callback mobile number"
                    value={callbackPhone}
                    onChange={(e) => setCallbackPhone(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn btn-primary" disabled={confirmBusy}>
                    {confirmBusy ? 'Sending Request...' : 'Send Urgent Request'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {result && !result.urgent && (
        <div className="banner-green">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 600, textTransform: 'uppercase' }}>
                Recommended Specialist
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a' }}>
                {result.final_specialty}
              </div>
            </div>
            <div className="chip-row" style={{ marginTop: 0 }}>
              <Badge variant="teal">{Math.round((result.confidence || 0) * 100)}% confidence</Badge>
              <Badge variant={routingBadge(result.routing).variant}>
                {routingBadge(result.routing).label}
              </Badge>
              {result.trend?.recurring && (
                <Badge variant="amber">
                  Recurring: {result.trend.specialty} ×{result.trend.count} (Last {result.trend.window_days} days)
                </Badge>
              )}
            </div>
          </div>

          <div className="chip-row">
            {(result.keywords || []).map((kw) => (
              <Badge key={kw} variant="neutral">
                {kw}
              </Badge>
            ))}
            {(result.negated_matches || []).map((neg) => (
              <Badge key={neg.pattern} variant="blue">
                ✓ Negation Check: &apos;{neg.pattern}&apos; negated
              </Badge>
            ))}
          </div>

          {matchedDoctors.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 8, color: '#0f172a' }}>
                Available {result.final_specialty} Doctors ({matchedDoctors.length}):
              </div>
              <div className="grid-3">
                {matchedDoctors.map((doc) => (
                  <div key={doc.id} className="card" style={{ padding: 14 }}>
                    <div style={{ fontWeight: 700 }}>{doc.users?.full_name || 'Doctor'}</div>
                    <div style={{ fontSize: 12.5, color: '#64748b' }}>
                      {doc.specialization} • {doc.contact || 'Contact on desk'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                sessionStorage.setItem('matched_specialty', result.final_specialty);
                navigate('/patient/doctors');
              }}
            >
              Book {result.final_specialty} Doctor →
            </button>
          </div>
        </div>
      )}
    </PatientLayout>
  );
}
