import { useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { appendSmsVoiceLog, getSmsVoiceLog } from '../services/features';

const QUICK_CMDS = ['OK', 'HELP', 'NO HEAT', 'MEDS', 'FOOD', 'STUCK', 'POWER', 'EVAC', 'STILL', 'RIDE'];

export default function SmsSimulatorModal({ open, onClose, residentPhone = '(312) 555-0199', onApplySms }) {
  const [input, setInput] = useState('OK');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [log, setLog] = useState(() => getSmsVoiceLog().filter((e) => e.channel === 'sms'));

  if (!open) return null;

  async function sendCommand(rawMsg) {
    const bodyText = String(rawMsg ?? input).trim();
    if (!bodyText) return;
    setSending(true);
    try {
      const res = await fetch(
        `/api/sms?format=json&from=${encodeURIComponent(residentPhone)}&body=${encodeURIComponent(bodyText)}`,
        { headers: { Accept: 'application/json' } }
      );
      let data;
      if (res.ok) {
        data = await res.json();
      } else {
        throw new Error('Fallback');
      }
      setReply(data.reply);
      const entry = appendSmsVoiceLog({
        channel: 'sms',
        from: residentPhone,
        body: bodyText,
        action: data.action,
        reply: data.reply,
      });
      setLog((prev) => [entry, ...prev].slice(0, 8));
      await onApplySms?.(data);
    } catch {
      const upper = bodyText.toUpperCase();
      const isOk = /\b(OK|SAFE)\b/.test(upper);
      const isEvac = /\bEVAC\b/.test(upper);
      const isStill = /\bSTILL\b/.test(upper);
      const isRide = /\bRIDE\b/.test(upper);
      const fallbackData = {
        receivedBody: bodyText,
        action: isOk ? 'ok' : isEvac || isStill ? 'fire' : 'help',
        status: isOk ? 'safe' : isEvac ? 'safe' : isStill ? 'due' : 'needs_help',
        fireStatus: isEvac ? 'evacuated' : isStill ? 'still_here' : isRide ? 'need_ride' : null,
        choices: upper.includes('HEAT') ? ['No heat'] : upper.includes('MED') ? ['Medication'] : upper.includes('FOOD') ? ['Food'] : upper.includes('STUCK') ? ['Stuck'] : upper.includes('POWER') ? ['Power out'] : isOk ? [] : ['Something else'],
        reply: isOk
          ? 'WarmCheck (offline): Marked SAFE.'
          : isEvac
            ? 'WarmCheck Fire Mode: Marked EVACUATED.'
            : isStill
              ? 'WarmCheck Fire Mode: Marked STILL HERE.'
              : 'WarmCheck: Help request logged! Call 911 for emergencies.',
      };
      setReply(fallbackData.reply);
      const entry = appendSmsVoiceLog({
        channel: 'sms',
        from: residentPhone,
        body: bodyText,
        action: fallbackData.action,
        reply: fallbackData.reply,
      });
      setLog((prev) => [entry, ...prev].slice(0, 8));
      await onApplySms?.(fallbackData);
    } finally {
      setSending(false);
    }
  }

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
        className="wc-card-enter max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl border-2 border-sky-500/80 bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-sky-link">
              SMS Check-In Webhook (/api/sms)
            </p>
            <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold text-ink">
              <MessageSquare className="h-6 w-6 text-sky-link" aria-hidden="true" />
              <span>Text &ldquo;OK&rdquo; or &ldquo;HELP&rdquo;</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close SMS check-in"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-edge bg-canvas text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm font-medium text-ink-muted">
          No smartphone data? Residents text keywords to your WarmCheck Twilio number. Test any
          command below to update your live check-in status.
        </p>

        <div className="flex flex-wrap gap-2">
          {QUICK_CMDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={sending}
              onClick={() => {
                setInput(cmd);
                sendCommand(cmd);
              }}
              className="wc-btn rounded-xl border-2 border-edge bg-canvas px-3 py-1.5 text-sm font-extrabold text-ink hover:border-amber-500"
            >
              {cmd}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendCommand(input);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type OK, HELP, NO HEAT, EVAC..."
            className="min-h-[48px] flex-1 rounded-xl border-2 border-edge bg-canvas px-3.5 py-2 text-base font-bold text-ink"
          />
          <button
            type="submit"
            disabled={sending}
            className="wc-btn inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-base font-extrabold text-slate-950 hover:bg-amber-300"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>

        {reply && (
          <div role="status" className="rounded-2xl border-2 border-emerald-500/60 bg-emerald-500/10 p-3.5 text-sm font-bold text-ink">
            <span className="block text-xs uppercase text-emerald-500">SMS Auto-Reply</span>
            {reply}
          </div>
        )}

        {log.length > 0 && (
          <div className="space-y-2 border-t border-edge-subtle pt-3">
            <p className="text-xs font-extrabold uppercase text-ink-muted">Recent SMS Check-Ins</p>
            <ul className="space-y-1.5 text-sm">
              {log.slice(0, 4).map((item) => (
                <li key={item.id} className="rounded-xl border border-edge-subtle bg-canvas px-3 py-2">
                  <span className="font-extrabold text-ink">&ldquo;{item.body}&rdquo;</span>{' '}
                  <span className="text-xs font-bold text-ink-muted">→ {item.action}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
