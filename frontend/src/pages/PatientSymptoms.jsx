import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import Badge from '../components/Badge';
import { AlertTriangleIcon, MicIcon, SpeakerIcon } from '../components/Icons';
import PatientLayout from '../components/PatientLayout';
import Stepper from '../components/Stepper';
import { getErrorMessage, speakText } from '../utils/booking';

const QUICK_SYMPTOMS = [
  { label: 'Chest Pain', phrase: 'chest pain', urgent: true },
  { label: 'Difficulty Breathing', phrase: 'difficulty breathing', urgent: true },
  { label: 'Severe Bleeding', phrase: 'severe bleeding', urgent: true },
  { label: 'Fever', phrase: 'fever', urgent: false },
  { label: 'Cough', phrase: 'cough', urgent: false },
  { label: 'Headache', phrase: 'headache', urgent: false },
  { label: 'Skin Rash', phrase: 'skin rash', urgent: false },
  { label: 'Joint Pain', phrase: 'joint pain', urgent: false },
  { label: 'Burning Urination', phrase: 'burning sensation while urinating', urgent: false },
  { label: 'Dizziness', phrase: 'dizziness', urgent: false },
];

export default function PatientSymptoms() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [matchedDoctors, setMatchedDoctors] = useState([]);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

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

  const handleAnalyze = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setMatchedDoctors([]);
    if (!text.trim()) {
      setError('Please describe or tap your symptoms before submitting.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/patient/symptoms', { text: text.trim() });
      const data = res.data;
      setResult(data);

      if (!data.urgent && data.final_specialty) {
        sessionStorage.setItem('matched_specialty', data.final_specialty);
        const docRes = await api.get('/patient/doctors', {
          params: { specialization: data.final_specialty },
        });
        setMatchedDoctors(docRes.data?.doctors || []);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to analyze symptoms'));
    } finally {
      setLoading(false);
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
                {item.urgent && <span className="symptom-urgent-tag">Urgent</span>}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Free-text description + voice + submit */}
        <div className="card">
          <h2 className="card-title">Describe what you are feeling in your own words:</h2>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, margin: '12px 0' }}>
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

      {result && result.urgent && (
        <div className="banner-red">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
                Urgent Red-Flag Symptom Detected: {result.matched_pattern}
              </div>
              <p style={{ margin: 0, fontSize: 14 }}>
                Our automated screening flagged an urgent symptom pattern. An alert has been raised
                for hospital staff. Please seek immediate emergency attention.
              </p>
            </div>
            <a href="tel:108" className="btn-emergency">
              <AlertTriangleIcon />
              <span>Emergency? Call 108</span>
            </a>
          </div>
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
