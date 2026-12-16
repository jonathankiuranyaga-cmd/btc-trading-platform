import React, { useEffect, useState } from 'react';
import { CalendarDays, RefreshCw, ShieldCheck } from 'lucide-react';

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function money(value) {
  return Number.isFinite(value)
    ? `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '--';
}

function formatTime(value) {
  if (!value) return '--';
  return new Date(value).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short'
  });
}

function outcomeLabel(trade) {
  if (trade.status === 'OPEN') return 'OPEN';
  if (trade.outcome_reason === 'TAKE_PROFIT_1') return 'WIN · TP1';
  if (trade.outcome_reason === 'STOP_AND_TP1_SAME_CANDLE') return 'LOSS · SAME BAR';
  if (trade.outcome_reason === 'STOP_LOSS') return 'LOSS · STOP';
  if (trade.outcome_reason === 'UTC_DAY_END') return `${trade.status} · DAY END`;
  return trade.status;
}

function Stat({ label, value, tone = 'text-white', detail }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-4">
      <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#777f8d]">{label}</div>
      <div className={`mt-2 font-mono text-xl font-bold ${tone}`}>{value}</div>
      {detail && <div className="mt-1 text-[10px] text-[#777f8d]">{detail}</div>}
    </div>
  );
}

export default function PaperTradeJournal() {
  const [day, setDay] = useState(todayUtc);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const loadReport = () => {
      fetch(`/api/trades/daily?day=${encodeURIComponent(day)}`)
        .then(response => {
          if (!response.ok) throw new Error(`Journal request failed (${response.status})`);
          return response.json();
        })
        .then(data => {
          if (!active) return;
          setReport(data);
          setError(null);
          setLoading(false);
        })
        .catch(loadError => {
          console.error('Error loading paper trade journal:', loadError);
          if (active) {
            setError(loadError.message);
            setLoading(false);
          }
        });
    };

    setLoading(true);
    loadReport();
    const refreshInterval = window.setInterval(loadReport, 30 * 1000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
    };
  }, [day]);

  const summary = report?.summary;
  const trades = report?.trades || [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#777f8d]">Signal tracking · paper trades</div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-white">
              <ShieldCheck className="h-5 w-5 text-[#f5c451]" />
              Daily Signal Journal
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#8d95a5]">
              While the backend is running, it checks every 3 minutes and records a paper trade when a live LONG or SHORT signal begins. Repeated polls of the same direction are deduplicated.
            </p>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2 text-xs text-[#a7adba]">
            <CalendarDays className="h-4 w-4 text-[#f5c451]" />
            <span>UTC day</span>
            <input
              type="date"
              value={day}
              onChange={event => setDay(event.target.value)}
              className="bg-transparent font-mono text-white outline-none"
            />
          </label>
        </div>
      </header>

      <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-xs leading-relaxed text-amber-100/80">
        Simulation only — no exchange orders are placed. TP1 before the stop counts as a win; a candle hitting both counts as a loss. Trades still open at UTC midnight close at the last available pre-midnight candle price. Win rate excludes breakeven trades; returns are unweighted price moves before fees and slippage, not account performance.
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
          Could not load the journal: {error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Signals logged" value={summary?.totalTrades ?? (loading ? '…' : 0)} />
        <Stat label="Successful" value={summary?.wins ?? 0} tone="text-emerald-400" />
        <Stat label="Unsuccessful" value={summary?.losses ?? 0} tone="text-red-400" />
        <Stat label="Still open" value={summary?.openTrades ?? 0} tone="text-[#f5c451]" />
        <Stat
          label="Win rate"
          value={summary?.winRatePercentage !== null && summary?.winRatePercentage !== undefined ? `${summary.winRatePercentage}%` : '--'}
          detail={`${summary?.resolvedTrades ?? 0} resolved · ${summary?.breakeven ?? 0} breakeven · ${summary?.totalReturnPercent ?? 0}% summed price moves`}
        />
      </div>

      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-white">Trades for {report?.date || day} UTC</h3>
            <p className="mt-1 text-[10px] text-[#777f8d]">Signal prices and outcomes are saved locally in the backend SQLite journal.</p>
          </div>
          {loading && <RefreshCw className="h-4 w-4 animate-spin text-[#f5c451]" />}
        </div>
        {trades.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="bg-black/20 text-[9px] uppercase tracking-[0.12em] text-[#777f8d]">
                <tr>
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Opened (UTC)</th>
                  <th className="px-4 py-3">Entry</th>
                  <th className="px-4 py-3">Signal confidence</th>
                  <th className="px-4 py-3">Stop</th>
                  <th className="px-4 py-3">TP1</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3 text-right">Return</th>
                </tr>
              </thead>
              <tbody>
                {trades.map(trade => (
                  <tr key={trade.id} className="border-t border-white/[0.05]">
                    <td className={`px-4 py-3 font-bold ${trade.direction === 'LONG' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {trade.direction}
                    </td>
                    <td className="px-4 py-3 text-[#a7adba]">{formatTime(trade.opened_at)}</td>
                    <td className="px-4 py-3 font-mono text-white">{money(trade.entry_price)}</td>
                    <td className="px-4 py-3 font-mono text-[#f5c451]">{trade.confidence_score}%</td>
                    <td className="px-4 py-3 font-mono text-red-300">{money(trade.stop_loss)}</td>
                    <td className="px-4 py-3 font-mono text-emerald-300">{money(trade.take_profit1)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-md px-2 py-1 text-[9px] font-extrabold ${
                        trade.status === 'WIN'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : trade.status === 'LOSS'
                            ? 'bg-red-500/10 text-red-300'
                            : trade.status === 'OPEN'
                              ? 'bg-amber-500/10 text-amber-300'
                              : 'bg-white/[0.06] text-[#a7adba]'
                      }`}>
                        {outcomeLabel(trade)}
                      </span>
                    </td>
                    <td className={`px-4 py-3 text-right font-mono font-bold ${
                      (trade.return_percent ?? 0) > 0
                        ? 'text-emerald-400'
                        : (trade.return_percent ?? 0) < 0
                          ? 'text-red-400'
                          : 'text-[#a7adba]'
                    }`}>
                      {trade.return_percent === null ? '--' : `${trade.return_percent > 0 ? '+' : ''}${trade.return_percent}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center">
            <div className="text-sm font-bold text-white">{loading ? 'Loading saved trades…' : 'No paper trades recorded for this UTC day'}</div>
            {!loading && (
              <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-[#8d95a5]">
                The tracker records only actionable LONG/SHORT signal transitions, and only while the ticker plus 4H, 15M, and 3M feeds are live.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
