import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BarChart2, CheckCircle2, RefreshCw } from 'lucide-react';
import { apiRequest } from '../api';

function formatPercent(value, digits = 2, showPositiveSign = false) {
  if (value === null || value === undefined) return '—';
  const formatted = Number(value).toFixed(digits);
  return `${showPositiveSign && value > 0 ? '+' : ''}${formatted}%`;
}

function formatUtcTime(timestamp) {
  return new Date(timestamp).toLocaleString(undefined, { timeZone: 'UTC' });
}

function MetricCard({ label, value, detail, tone = 'text-white' }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5">
      <div className="mb-1 text-xs font-semibold uppercase text-[#8d95a5]">{label}</div>
      <div className={`font-mono text-2xl font-bold ${tone}`}>{value}</div>
      <div className="mt-2 text-xs text-[#8d95a5]">{detail}</div>
    </div>
  );
}

function SampleCard({ label, metrics }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-black/20 p-4">
      <h4 className="text-xs font-bold uppercase tracking-wider text-[#a7adba]">{label}</h4>
      <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
        <div>
          <div className="text-[#777f8d]">Trades</div>
          <div className="mt-1 font-mono font-bold text-white">{metrics.totalTrades}</div>
        </div>
        <div>
          <div className="text-[#777f8d]">Win rate</div>
          <div className="mt-1 font-mono font-bold text-white">{formatPercent(metrics.winRatePercentage)}</div>
        </div>
        <div>
          <div className="text-[#777f8d]">Net return</div>
          <div className={`mt-1 font-mono font-bold ${metrics.netReturnPercentage >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {formatPercent(metrics.netReturnPercentage, 2, true)}
          </div>
        </div>
        <div>
          <div className="text-[#777f8d]">Max drawdown</div>
          <div className="mt-1 font-mono font-bold text-red-300">{formatPercent(metrics.maxDrawdownPercentage)}</div>
        </div>
      </div>
    </div>
  );
}

export default function BacktestView({ symbol }) {
  const backtestQuery = useQuery({
    queryKey: ['backtest', symbol],
    queryFn: () => apiRequest(`/api/backtest/run?symbol=${encodeURIComponent(symbol)}`),
    enabled: false,
    retry: false
  });
  const results = backtestQuery.data;
  const outOfSample = results?.outOfSample;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 md:p-6">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <BarChart2 className="h-5 w-5 text-[#f5c451]" />
            Strategy Performance Backtest
          </h2>
          <p className="mt-1 text-xs text-[#8d95a5]">
            Test a transparent indicator strategy on closed {symbol} 4-hour candles—not historical AI-generated signals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void backtestQuery.refetch()}
          disabled={backtestQuery.isFetching}
          className="inline-flex items-center gap-2 rounded-lg bg-[#f5c451] px-4 py-2.5 text-sm font-bold text-[#17140d] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${backtestQuery.isFetching ? 'animate-spin' : ''}`} />
          {backtestQuery.isFetching ? 'Running backtest…' : results ? 'Run again' : 'Run backtest'}
        </button>
      </header>

      {backtestQuery.error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {results ? 'Could not refresh the backtest; showing the previous results. ' : 'Could not run the backtest. '}
            {backtestQuery.error.message}
          </span>
        </div>
      )}

      {!results && !backtestQuery.isFetching && !backtestQuery.error && (
        <div className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-8 text-center">
          <p className="text-sm font-semibold text-white">Run a backtest to see measured performance</p>
          <p className="mt-2 text-xs text-[#8d95a5]">
            Results use live historical candles only. Generated fallback data is rejected.
          </p>
        </div>
      )}

      {backtestQuery.isFetching && !results && (
        <div className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-8 text-center text-sm text-[#8d95a5]">
          Fetching historical candles and calculating results…
        </div>
      )}

      {results && outOfSample && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-black/20 px-4 py-3 text-xs text-[#8d95a5]">
            <span>
              {results.dataSource} · {results.history.candlesAnalyzed} closed candles · {results.timeframe}
            </span>
            <span>
              Out-of-sample begins {formatUtcTime(results.history.outOfSampleStartTime)} UTC
            </span>
          </div>

          <section aria-label="Out-of-sample performance" className="space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white">Out-of-sample performance</h3>
              <p className="mt-1 text-[10px] text-[#8d95a5]">
                Latest 30% of the candle history; no strategy parameters were tuned on this period. Historical results are illustrative, not predictive or financial advice.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Win rate"
                value={formatPercent(outOfSample.winRatePercentage)}
                detail={`${outOfSample.winningTrades} wins · ${outOfSample.losingTrades} losses · ${outOfSample.totalTrades} trades`}
                tone="text-emerald-400"
              />
              <MetricCard
                label="Profit factor"
                value={outOfSample.profitFactor === null ? '—' : outOfSample.profitFactor.toFixed(2)}
                detail="Winning returns ÷ losing returns, after costs"
                tone="text-[#f5c451]"
              />
              <MetricCard
                label="Net return"
                value={formatPercent(outOfSample.netReturnPercentage, 2, true)}
                detail="Compounded at 1x exposure, after costs"
                tone={outOfSample.netReturnPercentage >= 0 ? 'text-emerald-400' : 'text-red-400'}
              />
              <MetricCard
                label="Max drawdown"
                value={formatPercent(outOfSample.maxDrawdownPercentage)}
                detail={`Expectancy ${formatPercent(outOfSample.expectancyPercentage, 4, true)} per trade`}
                tone="text-red-300"
              />
            </div>
          </section>

          <section className="grid gap-3 md:grid-cols-3" aria-label="In-sample and full-period comparison">
            <SampleCard label="In-sample · first 70%" metrics={results.inSample} />
            <SampleCard label="Out-of-sample · latest 30%" metrics={results.outOfSample} />
            <SampleCard label="Full history" metrics={results.fullPeriod} />
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5">
              <div>
                <h3 className="text-sm font-bold text-white">Out-of-sample by market condition</h3>
                <p className="mt-1 text-[10px] text-[#8d95a5]">Regime is classified from the 5-bar EMA20 slope at signal time.</p>
              </div>
              {results.performanceByCondition.length ? (
                <div className="space-y-2">
                  {results.performanceByCondition.map(condition => (
                    <div key={condition.condition} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-black/20 p-3">
                      <div>
                        <div className="text-sm font-semibold text-white">{condition.condition}</div>
                        <div className="mt-1 text-[10px] text-[#8d95a5]">{condition.totalTrades} trades · {condition.winningTrades} wins</div>
                      </div>
                      <div className="text-right font-mono text-xs">
                        <div className="font-bold text-white">{formatPercent(condition.winRatePercentage)} win rate</div>
                        <div className={condition.netReturnPercentage >= 0 ? 'mt-1 text-emerald-400' : 'mt-1 text-red-400'}>
                          {formatPercent(condition.netReturnPercentage, 2, true)} net
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg bg-black/20 p-4 text-xs text-[#8d95a5]">No out-of-sample trades were generated.</p>
              )}
            </section>

            <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5">
              <h3 className="text-sm font-bold text-white">Backtest assumptions</h3>
              <ul className="space-y-3 text-xs text-[#c2c7d0]">
                {[
                  `Taker fees: ${results.assumptions.feePerSidePercentage}% per side; slippage: ${results.assumptions.slippagePerSidePercentage}% per side.`,
                  `Entry: ${results.assumptions.entry}. Exit: ${results.assumptions.exit}.`,
                  results.assumptions.ambiguousCandle + '.',
                  results.assumptions.shorting + '.',
                  `${results.strategy}. Indicators use only data available at signal time.`,
                  results.assumptions.positionSizing + '.'
                ].map(item => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)]">
            <div className="border-b border-white/[0.06] px-5 py-4">
              <h3 className="text-sm font-bold text-white">Recent out-of-sample trades</h3>
            </div>
            {results.recentOutOfSampleTrades.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="text-[10px] uppercase tracking-wider text-[#777f8d]">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Entry time (UTC)</th>
                      <th className="px-5 py-3 font-semibold">Direction</th>
                      <th className="px-5 py-3 font-semibold">Condition</th>
                      <th className="px-5 py-3 font-semibold">Exit</th>
                      <th className="px-5 py-3 font-semibold">Net return</th>
                      <th className="px-5 py-3 font-semibold">Outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.recentOutOfSampleTrades.slice().reverse().map((trade, index) => (
                      <tr key={`${trade.entryTime}-${index}`} className="border-t border-white/[0.05] text-[#c2c7d0]">
                        <td className="whitespace-nowrap px-5 py-3">{formatUtcTime(trade.entryTime)}</td>
                        <td className={trade.direction === 'LONG' ? 'px-5 py-3 font-bold text-emerald-400' : 'px-5 py-3 font-bold text-red-400'}>
                          {trade.direction}
                        </td>
                        <td className="px-5 py-3">{trade.condition}</td>
                        <td className="px-5 py-3">{trade.exitReason.replaceAll('_', ' ')}</td>
                        <td className={trade.netReturnPercentage >= 0 ? 'px-5 py-3 font-mono text-emerald-400' : 'px-5 py-3 font-mono text-red-400'}>
                          {formatPercent(trade.netReturnPercentage, 4, true)}
                        </td>
                        <td className="px-5 py-3">{trade.outcome}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="p-5 text-xs text-[#8d95a5]">No out-of-sample trades to display.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
