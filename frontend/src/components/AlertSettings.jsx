import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Send, ShieldCheck } from 'lucide-react';

export default function AlertSettings() {
  const [telegramStatus, setTelegramStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let active = true;
    const refreshStatus = () => {
      fetch('/api/telegram/status')
        .then(response => {
          if (!response.ok) throw new Error(`Telegram status request failed (${response.status})`);
          return response.json();
        })
        .then(status => {
          if (active) {
            setTelegramStatus(status);
            setLoading(false);
            setMessage(null);
          }
        })
        .catch(error => {
          console.error('Error loading Telegram status:', error);
          if (active) {
            setMessage({ type: 'error', text: error.message });
            setLoading(false);
          }
        });
    };

    refreshStatus();
    const interval = window.setInterval(refreshStatus, 30 * 1000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const sendTestMessage = async () => {
    setSending(true);
    setMessage(null);
    try {
      const response = await fetch('/api/telegram/test', { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || `Telegram test failed (${response.status})`);
      setMessage({ type: 'success', text: result.message });
    } catch (error) {
      console.error('Telegram test message failed:', error);
      setMessage({ type: 'error', text: error.message });
    } finally {
      setSending(false);
    }
  };

  const configured = telegramStatus?.configured === true;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 md:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-[#f5c451]/20 bg-[#f5c451]/[0.08] p-2.5">
            <Bell className="h-5 w-5 text-[#f5c451]" />
          </div>
          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#777f8d]">Notifications</div>
            <h2 className="text-xl font-extrabold tracking-tight text-white">Telegram Alerts</h2>
            <p className="mt-1 text-xs text-[#8d95a5]">
              Receive paper-signal entries and outcomes through your Telegram bot.
            </p>
          </div>
        </div>
      </header>

      <section className="space-y-5 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">Connection status</h3>
            <p className="mt-1 text-xs text-[#8d95a5]">
              {loading ? 'Checking backend configuration…' : configured ? 'Bot credentials are configured on the backend.' : 'Telegram is not configured yet.'}
            </p>
          </div>
          <span className={`rounded-lg border px-3 py-2 text-[10px] font-extrabold uppercase ${
            configured
              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
              : 'border-amber-500/20 bg-amber-500/10 text-amber-300'
          }`}>
            {loading ? 'Checking' : configured ? 'Configured' : 'Not configured'}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <AlertType title="New paper signal" description="A new LONG or SHORT signal starts while market feeds are live." />
          <AlertType title="Paper trade result" description="TP1, stop-loss, ambiguous same-candle, or UTC day-end outcome." />
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-white">Setup</h4>
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-[#a7adba]">
            <li>Create a Telegram bot with <span className="font-semibold text-white">@BotFather</span> and copy its bot token.</li>
            <li>Start a private chat with your bot and obtain your Telegram chat ID.</li>
            <li>Set <code className="text-[#f5c451]">TELEGRAM_BOT_TOKEN</code> and <code className="text-[#f5c451]">TELEGRAM_CHAT_ID</code> in <code className="text-[#f5c451]">backend/.env</code>, then restart the backend.</li>
          </ol>
          <p className="mt-3 flex items-start gap-2 text-[10px] leading-relaxed text-amber-200/80">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Keep the token server-side. Do not paste it into the browser, source code, or chat.
          </p>
        </div>

        {message && (
          <div
            role={message.type === 'error' ? 'alert' : 'status'}
            className={`rounded-lg border px-3 py-2 text-xs ${
              message.type === 'error'
                ? 'border-red-500/20 bg-red-500/[0.07] text-red-300'
                : 'border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-300'
            }`}
          >
            {message.text}
          </div>
        )}

        <button
          type="button"
          onClick={sendTestMessage}
          disabled={!configured || loading || sending}
          className="flex items-center gap-2 rounded-xl bg-[#f5c451] px-4 py-2.5 text-xs font-extrabold text-[#17140d] transition hover:bg-[#f5c451]/90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {sending ? <Bell className="h-4 w-4 animate-pulse" /> : <Send className="h-4 w-4" />}
          {sending ? 'Sending test…' : 'Send test message'}
        </button>
      </section>

      <p className="text-center text-[10px] text-[#777f8d]">
        Telegram alerts report simulated signal activity only. They do not execute or manage exchange orders.
      </p>
    </div>
  );
}

function AlertType({ title, description }) {
  return (
    <div className="flex gap-3 rounded-xl border border-white/[0.06] bg-black/20 p-4">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
      <div>
        <h4 className="text-xs font-bold text-white">{title}</h4>
        <p className="mt-1 text-[10px] leading-relaxed text-[#8d95a5]">{description}</p>
      </div>
    </div>
  );
}
