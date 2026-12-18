import React from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

export default function TradeSignals({ signal, loading, error }) {
  if (!signal) {
    if (loading) return <div className="p-6 text-center text-gray-400">Loading signal data…</div>;
    return (
      <div role={error ? 'alert' : undefined} className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-6 text-center text-sm text-[#a7adba]">
        {error ? `Signal data is unavailable: ${error}` : 'Signal data is unavailable.'}
      </div>
    );
  }

  const news = signal.newsAnalysis;
  const directionStyle = signal.direction === 'LONG'
    ? 'bg-green-500/20 text-green-400'
    : signal.direction === 'SHORT'
      ? 'bg-red-500/20 text-red-400'
      : 'bg-white/[0.06] text-[#a7adba]';

  return (
    <div className="space-y-6">
      <div className="bg-[#181a20] border border-[#2b313a] rounded-xl p-6 shadow-lg flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#f0b90b]" />
            AI Trade Signal Generator
          </h2>
          <p className="text-xs text-gray-400 mt-1">Structured quantitative opportunities based on multi-timeframe alignment.</p>
        </div>
        <div className={`px-4 py-2 rounded-lg text-sm font-bold uppercase ${
          signal.direction === 'WAIT'
            ? 'bg-red-500/10 text-red-300 border border-red-500/20'
            : signal.classification === 'HIGH CONFIDENCE'
              ? 'bg-green-500/20 text-green-400 border border-green-500/30'
              : 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
        }`}>
          {signal.classification}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#181a20] border border-[#2b313a] rounded-xl p-6 shadow-lg space-y-4">
          <h3 className="text-md font-bold text-white border-b border-[#2b313a] pb-3 flex items-center justify-between">
            <span>Trade Parameters: {signal.symbol}</span>
            <span className={`text-sm px-3 py-1 rounded font-bold ${directionStyle}`}>
              {signal.direction}
            </span>
          </h3>

          {signal.direction === 'WAIT' ? (
            <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4 text-sm leading-relaxed text-[#a7adba]">
              No trade is recommended right now. Wait for 4H and 15M alignment, 3M entry confirmation, and reassess the live-news context.
            </div>
          ) : (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-1 border-b border-[#0b0e11]">
              <span className="text-gray-400">Current Price</span>
              <span className="font-mono text-white">${signal.currentPrice.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#0b0e11]">
              <span className="text-gray-400">Entry Zone</span>
              <span className="font-mono text-[#f0b90b] font-bold">{signal.entryZone}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#0b0e11]">
              <span className="text-gray-400">Stop-Loss</span>
              <span className="font-mono text-red-400 font-bold">${signal.stopLoss.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#0b0e11]">
              <span className="text-gray-400">Take-Profit 1</span>
              <span className="font-mono text-green-400">${signal.takeProfit1.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#0b0e11]">
              <span className="text-gray-400">Take-Profit 2</span>
              <span className="font-mono text-green-400">${signal.takeProfit2.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#0b0e11]">
              <span className="text-gray-400">Take-Profit 3</span>
              <span className="font-mono text-green-400">${signal.takeProfit3.toLocaleString()}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-gray-400">Risk-to-Reward Ratio</span>
              <span className="font-mono text-white font-bold">1 : {signal.riskRewardRatio}</span>
            </div>
          </div>
          )}
        </div>

        <div className="bg-[#181a20] border border-[#2b313a] rounded-xl p-6 shadow-lg space-y-6">
          <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-300">News input</h4>
              <span className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                news?.status === 'live' && news?.usedInSignal
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : news?.status === 'stale'
                    ? 'bg-amber-500/10 text-amber-300'
                    : 'bg-white/[0.06] text-[#8d95a5]'
              }`}>
                {news?.usedInSignal ? 'USED IN SIGNAL' : news?.status?.toUpperCase() || 'UNAVAILABLE'}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className={`text-sm font-extrabold ${
                news?.sentiment === 'BULLISH' ? 'text-emerald-400' : news?.sentiment === 'BEARISH' ? 'text-red-400' : 'text-white'
              }`}>{news?.sentiment || 'UNAVAILABLE'}</span>
              <span className="text-xs text-gray-400">
                {news?.articlesAnalyzed || 0} headlines · score {news?.score ?? 0}
                {news?.usedInSignal ? ` · signal weight ${news.contribution > 0 ? '+' : ''}${news.contribution}` : ''}
              </span>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-[#777f8d]">
              {news?.usedInSignal
                ? news.analysisMode === 'openai'
                  ? `OpenAI contextual analysis (${news.model}) evaluates recent RSS headline excerpts alongside multi-timeframe confirmation.`
                  : 'RSS headline keyword fallback is combined with multi-timeframe confirmation.'
                : 'No reliable recent news vote was applied. Direction is technical-only or set to wait; confidence is limited.'}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Supporting Reasons:</h4>
            <ul className="space-y-2">
              {signal.supportingReasons.map((reason, idx) => (
                <li key={idx} className="text-sm text-gray-300 flex items-start gap-2 bg-[#0b0e11] p-3 rounded-lg border border-[#2b313a]">
                  <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Invalidation Conditions:</h4>
            <ul className="space-y-2">
              {signal.invalidationConditions.map((cond, idx) => (
                <li key={idx} className="text-sm text-gray-300 flex items-start gap-2 bg-[#0b0e11] p-3 rounded-lg border border-[#2b313a]">
                  <XCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                  <span>{cond}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
