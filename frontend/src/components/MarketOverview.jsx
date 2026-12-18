import React from 'react';
import { TrendingUp, TrendingDown, DollarSign, Activity, Zap, ShieldAlert } from 'lucide-react';

export default function MarketOverview({ ticker, signal, marketDataStatus, loading, error }) {
  if (!ticker || !signal) {
    if (loading) {
      return <div className="p-6 text-center text-gray-400">Loading market data…</div>;
    }

    return (
      <div role={error ? 'alert' : undefined} className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-6 text-center text-sm text-[#a7adba]">
        {error ? `Market overview is unavailable: ${error}` : 'Market overview data is unavailable.'}
      </div>
    );
  }

  const isPositive = ticker.priceChangePercent >= 0;
  const t4h = signal.timeframeAnalysis.fourHour;
  const tickerStatus = marketDataStatus?.ticker?.status || 'unknown';
  const dataStatusLabel = tickerStatus === 'live'
    ? 'Updated from Binance'
    : tickerStatus === 'fallback'
      ? 'Fallback data active'
      : tickerStatus === 'stale'
        ? 'Market feed stale'
        : 'Data source unknown';
  const dataStatusColor = tickerStatus === 'live'
    ? 'bg-emerald-400'
    : tickerStatus === 'fallback' || tickerStatus === 'stale'
      ? 'bg-amber-400'
      : 'bg-[#777f8d]';

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#777f8d]">Market command</div>
          <h2 className="text-xl font-extrabold tracking-tight text-white md:text-2xl">{ticker.symbol.replace('USDT', '')} overview</h2>
        </div>
        <div className="hidden items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[11px] text-[#8d95a5] sm:flex">
          <span className={`h-1.5 w-1.5 rounded-full ${dataStatusColor}`}></span>
          {dataStatusLabel}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 shadow-[0_16px_50px_rgba(0,0,0,0.16)]">
          <div className="flex items-center justify-between text-gray-400 text-sm mb-2">
            <span>{ticker.symbol.replace('USDT', '')} / USDT Price</span>
            <DollarSign className="w-4 h-4 text-[#f0b90b]" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            ${ticker.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <div className={`flex items-center space-x-1 mt-2 text-sm font-semibold ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
            {isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            <span>{isPositive ? '+' : ''}{ticker.priceChangePercent}% (24h)</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 shadow-[0_16px_50px_rgba(0,0,0,0.16)]">
          <div className="flex items-center justify-between text-gray-400 text-sm mb-2">
            <span>4H Market Trend</span>
            <Activity className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-xl font-bold text-white uppercase">{t4h.trend}</div>
          <div className="text-xs text-gray-400 mt-2">
            Support: ${t4h.support.toLocaleString()} | Res: ${t4h.resistance.toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 shadow-[0_16px_50px_rgba(0,0,0,0.16)]">
          <div className="flex items-center justify-between text-gray-400 text-sm mb-2">
            <span>AI Confidence Score</span>
            <Zap className="w-4 h-4 text-yellow-400" />
          </div>
          <div className="text-2xl font-bold text-yellow-400">
            {signal.confidenceScore}% <span className="text-sm font-normal text-gray-400">({signal.classification})</span>
          </div>
          <div className="text-xs text-gray-400 mt-2">
            Bias: <span className="text-white font-bold">{signal.direction}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 shadow-[0_16px_50px_rgba(0,0,0,0.16)]">
          <div className="flex items-center justify-between text-gray-400 text-sm mb-2">
            <span>24h Trading Volume</span>
            <Activity className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-xl font-bold font-mono text-white">
            ${(ticker.quoteVolume / 1e9).toFixed(2)}B USDT
          </div>
          <div className="text-xs text-gray-400 mt-2">High: ${ticker.highPrice.toLocaleString()}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 shadow-[0_16px_50px_rgba(0,0,0,0.16)] md:p-6 lg:col-span-2">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#f0b90b]"></span>
            AI Synthesis &amp; Multi-Timeframe Alignment
          </h2>
          <p className="text-gray-300 text-sm leading-relaxed">
            The signal combines 4H, 15M, and 3M technical structure with recent RSS headline sentiment when enough fresh headlines are available.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
            <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
              <div className="text-xs text-gray-400">4H Trend</div>
              <div className="text-sm font-bold text-white mt-1">{t4h.trend}</div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
              <div className="text-xs text-gray-400">15M Setup</div>
              <div className="text-sm font-bold text-white mt-1">{signal.timeframeAnalysis.fifteenMin.trend}</div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
              <div className="text-xs text-gray-400">RSI (14)</div>
              <div className="text-sm font-bold text-white mt-1">{t4h.rsi}</div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4">
              <div className="text-xs text-gray-400">RSS News</div>
              <div className={`mt-1 text-sm font-bold ${
                signal.newsSentiment === 'BULLISH' ? 'text-emerald-400' : signal.newsSentiment === 'BEARISH' ? 'text-red-400' : 'text-white'
              }`}>{signal.newsSentiment || 'UNAVAILABLE'}</div>
              <div className="mt-1 text-[10px] text-[#777f8d]">
                {signal.newsAnalysis?.articlesAnalyzed || 0} headlines · {signal.newsAnalysis?.status || 'unknown'}
              </div>
            </div>
          </div>
          <div className="pt-2">
            <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Supporting Reasons:</h4>
            <ul className="space-y-1.5">
              {signal.supportingReasons.map((reason, idx) => (
                <li key={idx} className="text-sm text-gray-300 flex items-start gap-2">
                  <span className="text-green-500 font-bold">✓</span> {reason}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 shadow-[0_16px_50px_rgba(0,0,0,0.16)] md:p-6">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-md font-bold text-white">Active Setup</h3>
              <span className={`px-3 py-1 rounded text-xs font-bold ${
                signal.direction === 'LONG'
                  ? 'bg-green-500/20 text-green-400'
                  : signal.direction === 'SHORT'
                    ? 'bg-red-500/20 text-red-400'
                    : 'bg-white/[0.06] text-[#a7adba]'
              }`}>
                {signal.direction}
              </span>
            </div>
            {signal.direction === 'WAIT' ? (
              <div className="rounded-xl border border-white/[0.06] bg-black/20 p-4 text-sm text-[#a7adba]">
                No entry setup yet. Wait for 4H and 15M alignment before considering a trade.
              </div>
            ) : (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-[#2b313a] pb-2">
                <span className="text-gray-400">Entry Zone:</span>
                <span className="font-mono text-white">{signal.entryZone}</span>
              </div>
              <div className="flex justify-between border-b border-[#2b313a] pb-2">
                <span className="text-gray-400">Stop-Loss:</span>
                <span className="font-mono text-red-400">${signal.stopLoss.toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-b border-[#2b313a] pb-2">
                <span className="text-gray-400">Take-Profit 2:</span>
                <span className="font-mono text-green-400">${signal.takeProfit2.toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-b border-[#2b313a] pb-2">
                <span className="text-gray-400">Risk-to-Reward:</span>
                <span className="font-mono text-white">1 : {signal.riskRewardRatio}</span>
              </div>
            </div>
            )}
          </div>
          <div className="mt-4 bg-[#0b0e11] p-3 rounded-lg border border-[#2b313a] text-xs text-gray-400 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-yellow-500 flex-shrink-0" />
            <span>Default Risk: {signal.maxRiskPercent}% of account equity.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
