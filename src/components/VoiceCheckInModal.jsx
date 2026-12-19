import { useCallback, useEffect, useState } from 'react';
import { Mic, MicOff, PhoneCall, Volume2, X } from 'lucide-react';
import { appendSmsVoiceLog } from '../services/features';

export default function VoiceCheckInModal({
  open,
  onClose,
  onAction,
  residentName = 'Resident',
}) {
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState('');

  const speakPrompt = useCallback((text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 0.95;
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeaking(false);
    }
  }, []);

  const handleDigit = useCallback(
    async (digit) => {
      if (digit === '1') {
        setFeedback('Pressed 1 — Marking you SAFE.');
        appendSmsVoiceLog({ channel: 'voice', from: residentName, body: 'Pressed 1 (OK)', action: 'ok' });
        speakPrompt('Thank you. You are marked safe for the next 24 hours.');
        await onAction?.('ok');
      } else if (digit === '2') {
        setFeedback('Pressed 2 — Opening help request.');
        appendSmsVoiceLog({ channel: 'voice', from: residentName, body: 'Pressed 2 (HELP)', action: 'help' });
        speakPrompt('Opening your help request now. For emergencies, hang up and dial 9 1 1.');
        await onAction?.('help');
      } else if (digit === '3') {
        setFeedback('Pressed 3 — Marked Evacuated (Fire Mode).');
        appendSmsVoiceLog({ channel: 'voice', from: residentName, body: 'Pressed 3 (EVACUATED)', action: 'evacuated' });
        speakPrompt('Marked evacuated under Fire Mode.');
        await onAction?.('evacuated');
      } else if (digit === '9') {
        setFeedback('For life-threatening emergencies, please dial 911 immediately.');
        speakPrompt('For life-threatening emergencies, please dial 9 1 1 immediately.');
      }
    },
    [onAction, residentName, speakPrompt]
  );

  useEffect(() => {
    if (!open) {
      window.speechSynthesis?.cancel?.();
      return undefined;
    }
    setFeedback('');
    setTranscript('');
    speakPrompt(
      'Hello, this is WarmCheck. Press 1 or say OK if you are warm and safe. Press 2 or say Help if you need assistance. Press 3 if you evacuated.'
    );
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (['1', '2', '3', '9'].includes(e.key)) handleDigit(e.key);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.speechSynthesis?.cancel?.();
    };
  }, [open, onClose, handleDigit, speakPrompt]);

  function handleStartMic() {
    const SpeechRec =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      setFeedback('Voice recognition is unavailable in this browser. Tap 1, 2, or 3 below.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListening(true);
      setFeedback('Listening... say "OK", "safe", "help", or "evacuated".');
      rec.onresult = (event) => {
        const spoken = String(event.results?.[0]?.[0]?.transcript || '').trim();
        setTranscript(spoken);
        const lower = spoken.toLowerCase();
        if (/(ok|okay|safe|fine|good|one|1)/.test(lower)) {
          handleDigit('1');
        } else if (/(help|need|hurt|cold|two|2)/.test(lower)) {
          handleDigit('2');
        } else if (/(evac|left|fire|three|3)/.test(lower)) {
          handleDigit('3');
        } else {
          setFeedback(`Heard "${spoken}". Tap 1 if OK or 2 if you need help.`);
        }
      };
      rec.onerror = () => setFeedback('Could not hear speech. Use the keypad buttons below.');
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
      setFeedback('Microphone unavailable. Tap 1, 2, or 3 below.');
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-modal-title"
        className="wc-card-enter w-full max-w-md space-y-5 rounded-3xl border-2 border-amber-500 bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-accent-text">
              Voice Check-In (IVR + Speech)
            </p>
            <h2 id="voice-modal-title" className="font-display text-2xl font-extrabold text-ink">
              &ldquo;Press 1 if OK&rdquo;
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice check-in"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-edge bg-canvas text-ink hover:bg-surface-hover"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-edge-subtle bg-canvas p-4">
          <div className="flex items-center gap-3">
            <Volume2
              className={`h-7 w-7 text-accent-text ${speaking ? 'animate-pulse' : ''}`}
              aria-hidden="true"
            />
            <span className="text-sm font-bold text-ink">
              {speaking ? 'Speaking prompt...' : 'Press a key (1 / 2 / 3) or speak'}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              speakPrompt(
                'Press 1 if you are OK. Press 2 if you need help. Press 3 if evacuated.'
              )
            }
            className="text-xs font-extrabold text-sky-link underline"
          >
            Replay
          </button>
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-1 gap-2.5">
          <button
            type="button"
            onClick={() => handleDigit('1')}
            className="wc-btn flex min-h-[64px] items-center justify-between rounded-2xl bg-emerald-500 px-5 py-3 text-xl font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            <span>Press 1 — I&apos;m OK</span>
            <span className="rounded-lg bg-slate-950/15 px-3 py-1 text-base">1</span>
          </button>
          <button
            type="button"
            onClick={() => handleDigit('2')}
            className="wc-btn flex min-h-[64px] items-center justify-between rounded-2xl bg-red-600 px-5 py-3 text-xl font-extrabold text-white hover:bg-red-500"
          >
            <span>Press 2 — I need help</span>
            <span className="rounded-lg bg-white/20 px-3 py-1 text-base">2</span>
          </button>
          <button
            type="button"
            onClick={() => handleDigit('3')}
            className="wc-btn flex min-h-[56px] items-center justify-between rounded-2xl border-2 border-amber-500 bg-amber-400/20 px-5 py-2.5 text-lg font-extrabold text-ink hover:bg-amber-400/35"
          >
            <span>Press 3 — 🔥 Evacuated</span>
            <span className="rounded-lg bg-amber-400 px-3 py-0.5 text-base text-slate-950">3</span>
          </button>
          <a
            href="tel:911"
            onClick={() => handleDigit('9')}
            className="wc-btn flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-edge bg-canvas px-4 py-2 text-base font-extrabold text-ink hover:border-red-500"
          >
            <PhoneCall className="h-5 w-5 text-red-500" aria-hidden="true" />
            <span>Press 9 — Call 911</span>
          </a>
        </div>

        {/* Speech Button */}
        <button
          type="button"
          onClick={handleStartMic}
          className={`wc-btn flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 px-4 py-2.5 text-base font-extrabold ${
            listening
              ? 'border-amber-400 bg-amber-400 text-slate-950'
              : 'border-edge bg-canvas text-ink hover:border-amber-500'
          }`}
        >
          {listening ? (
            <>
              <MicOff className="h-5 w-5 animate-pulse" aria-hidden="true" />
              <span>Listening...</span>
            </>
          ) : (
            <>
              <Mic className="h-5 w-5 text-accent-text" aria-hidden="true" />
              <span>Speak your reply instead</span>
            </>
          )}
        </button>

        {(feedback || transcript) && (
          <div role="status" className="rounded-xl border border-edge-subtle bg-canvas p-3 text-sm font-bold text-ink">
            {transcript && <p className="text-ink-muted">Heard: &ldquo;{transcript}&rdquo;</p>}
            {feedback && <p>{feedback}</p>}
          </div>
        )}

        <p className="text-xs font-semibold text-ink-muted">
          Twilio Voice webhook ready at <code>/api/voice</code> for automated outbound landline calls.
        </p>
      </div>
    </div>
  );
}
