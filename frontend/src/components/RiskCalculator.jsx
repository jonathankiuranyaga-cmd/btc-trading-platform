import React, { useEffect, useState } from 'react';
import { Calculator, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';

function getSignalEntry(signal, currentPrice) {
  const range = signal?.entryZone?.match(/[\d,.]+/g);
  if (range?.length >= 2) {
    return Math.round(((Number(range[0].replace(/,/g, '')) + Number(range[1].replace(/,/g, ''))) / 2) * 100) / 100;
  }
  return signal?.currentPrice || currentPrice || '';
}

function money(value) {
  return Number.isFinite(value)
    ? value.toLocaleString(undefined, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '--';
}

function PriceInput({ label, value, onChange }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#8d95a5]">{label}</span>
      <span className="flex items-center rounded-xl border border-white/[0.08] bg-black/20 px-3 focus-within:border-[#f5c451]/60">
        <span className="text-xs text-[#777f8d]">$</span>
        <input
          type="number"
          min="0"
          step="any"
          value={value}
          onChange={event => onChange(event.target.value)}
          className="w-full bg-transparent px-2 py-2.5 font-mono text-sm text-white outline-none"
        />
      </span>
    </label>
  );
}

export default function RiskCalculator({ currentPrice, signal }) {
  const [equity, setEquity] = useState('10000');
  const [riskPercent, setRiskPercent] = useState('1');
  const [entry, setEntry] = useState(() => String(getSignalEntry(signal, currentPrice)));
  const [stopLoss, setStopLoss] = useState(() => String(signal?.stopLoss || ''));
  const [takeProfit1, setTakeProfit1] = useState(() => String(signal?.takeProfit1 || ''));
  const [takeProfit2, setTakeProfit2] = useState(() => String(signal?.takeProfit2 || ''));
  const [takeProfit3, setTakeProfit3] = useState(() => String(signal?.takeProfit3 || ''));
  const [leverage, setLeverage] = useState('10');

  useEffect(() => {
    setEntry(String(getSignalEntry(signal, currentPrice)));
    setStopLoss(String(signal?.stopLoss || ''));
    setTakeProfit1(String(signal?.takeProfit1 || ''));
    setTakeProfit2(String(signal?.takeProfit2 || ''));
    setTakeProfit3(String(signal?.takeProfit3 || ''));
  }, [signal, currentPrice]);

  const accountEquity = Number(equity);
  const risk = Number(riskPercent);
  const entryPrice = Number(entry);
  const stop = Number(stopLoss);
  const leverageValue = Number(leverage);
  const riskAmount = accountEquity * risk / 100;
  const stopDistance = Math.abs(entryPrice - stop);
  const positionSize = stopDistance > 0 ? riskAmount / stopDistance : 0;
  const positionValue = positionSize * entryPrice;
  const marginRequired = leverageValue > 0 ? positionValue / leverageValue : 0;
  const direction = signal?.direction === 'LONG' || signal?.direction === 'SHORT' ? signal.direction : 'WAIT';
  const directionFactor = direction === 'LONG' ? 1 : direction === 'SHORT' ? -1 : 0;
  const isValid = Number.isFinite(accountEquity) && accountEquity > 0
    && Number.isFinite(risk) && risk > 0
    && Number.isFinite(entryPrice) && entryPrice > 0
    && Number.isFinite(stop) && stop > 0 && stop !== entryPrice
    && Number.isFinite(leverageValue) && leverageValue > 0
    && direction !== 'WAIT';

  const outcomes = [
    { label: 'Take profit 1', price: Number(takeProfit1) },
    { label: 'Take profit 2', price: Number(takeProfit2) },
    { label: 'Take profit 3', price: Number(takeProfit3) }
  ].filter(target => Number.isFinite(target.price) && target.price > 0);

  const getProfitLoss = price => (price - entryPrice) * positionSize * directionFactor;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#777f8d]">Position planning</div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-white">
              <Calculator className="h-5 w-5 text-[#f5c451]" />
              Signal P&amp;L Calculator
            </h2>
            <p className="mt-1 text-xs text-[#8d95a5]">
              Estimate position size and potential profit or loss using the active signal.
            </p>
          </div>
          <div className={`rounded-lg border px-3 py-2 text-xs font-extrabold ${
            direction === 'LONG'
              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
              : direction === 'SHORT'
                ? 'border-red-500/20 bg-red-500/10 text-red-400'
                : 'border-white/[0.08] bg-black/20 text-[#8d95a5]'
          }`}>
            {signal ? `${signal.symbol} · ${direction}` : 'NO SIGNAL'}
          </div>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <form onSubmit={event => event.preventDefault()} className="space-y-5 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 md:p-6">
          <div>
            <h3 className="text-sm font-bold text-white">Account &amp; risk</h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#8d95a5]">Account balance</span>
                <span className="flex items-center rounded-xl border border-white/[0.08] bg-black/20 px-3 focus-within:border-[#f5c451]/60">
                  <span className="text-xs text-[#777f8d]">$</span>
                  <input type="number" min="0" step="any" value={equity} onChange={event => setEquity(event.target.value)} className="w-full bg-transparent px-2 py-2.5 font-mono text-sm text-white outline-none" />
                </span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#8d95a5]">Risk per trade</span>
                <span className="flex items-center rounded-xl border border-white/[0.08] bg-black/20 px-3 focus-within:border-[#f5c451]/60">
                  <input type="number" min="0" step="any" value={riskPercent} onChange={event => setRiskPercent(event.target.value)} className="w-full bg-transparent py-2.5 font-mono text-sm text-white outline-none" />
                  <span className="text-xs text-[#777f8d]">%</span>
                </span>
              </label>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white">Signal prices <span className="ml-1 text-[10px] font-medium text-[#777f8d]">editable</span></h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <PriceInput label="Entry price" value={entry} onChange={setEntry} />
              <PriceInput label="Stop loss" value={stopLoss} onChange={setStopLoss} />
              <PriceInput label="Take profit 1" value={takeProfit1} onChange={setTakeProfit1} />
              <PriceInput label="Take profit 2" value={takeProfit2} onChange={setTakeProfit2} />
              <PriceInput label="Take profit 3" value={takeProfit3} onChange={setTakeProfit3} />
              <label className="block">
                <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#8d95a5]">Leverage</span>
                <span className="flex items-center rounded-xl border border-white/[0.08] bg-black/20 px-3 focus-within:border-[#f5c451]/60">
                  <input type="number" min="1" step="1" value={leverage} onChange={event => setLeverage(event.target.value)} className="w-full bg-transparent py-2.5 font-mono text-sm text-white outline-none" />
                  <span className="text-xs text-[#777f8d]">x</span>
                </span>
              </label>
            </div>
          </div>
          {!isValid && (
            <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/[0.07] px-3 py-2 text-xs text-red-300">
              {direction === 'WAIT'
                ? 'The current signal is WAIT. P&L estimates require a LONG or SHORT signal.'
                : 'Enter a positive balance, risk, entry, stop loss, and leverage. Entry and stop loss must differ.'}
            </p>
          )}
        </form>

        <section className="space-y-5 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 md:p-6">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Estimated trade outcome</h3>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#777f8d]">Before fees &amp; funding</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Summary label="Max loss at stop" value={isValid ? `-${money(riskAmount)}` : '--'} tone="text-red-400" icon={<TrendingDown className="h-4 w-4" />} />
              <Summary label="Position size" value={isValid ? `${positionSize.toFixed(8)} ${signal?.symbol?.replace('USDT', '') || 'BTC'}` : '--'} tone="text-[#f5c451]" />
              <Summary label="Position value" value={isValid ? money(positionValue) : '--'} />
              <Summary label="Est. margin needed" value={isValid ? money(marginRequired) : '--'} />
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold text-white">Profit at signal targets</h3>
            <div className="overflow-hidden rounded-xl border border-white/[0.06]">
              <div className="grid grid-cols-[1fr_1fr_1fr] bg-black/20 px-3 py-2 text-[9px] font-bold uppercase tracking-[0.12em] text-[#777f8d]">
                <span>Target</span><span>Price</span><span className="text-right">Est. P&amp;L</span>
              </div>
              {isValid && outcomes.length ? outcomes.map(target => {
                const pnl = getProfitLoss(target.price);
                const isProfit = pnl >= 0;
                return (
                  <div key={target.label} className="grid grid-cols-[1fr_1fr_1fr] items-center border-t border-white/[0.05] px-3 py-3 text-xs">
                    <span className="font-semibold text-[#cbd0d8]">{target.label}</span>
                    <span className="font-mono text-[#a7adba]">{money(target.price)}</span>
                    <span className={`text-right font-mono font-bold ${isProfit ? 'text-emerald-400' : 'text-red-400'}`}>
                      {isProfit ? '+' : ''}{money(pnl)}
                    </span>
                  </div>
                );
              }) : (
                <div className="border-t border-white/[0.05] px-3 py-5 text-center text-xs text-[#777f8d]">
                  {isValid ? 'No take-profit prices available in this signal.' : 'Enter valid prices to calculate P&L.'}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3 text-xs text-[#8d95a5]">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#f5c451]" />
              <span>
                Estimates use your risk budget to size the position against the stop distance. Actual results vary with execution, fees, slippage, and funding.
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function Summary({ label, value, tone = 'text-white', icon }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
      <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#777f8d]">
        {icon}
        {label}
      </div>
      <div className={`mt-2 break-all font-mono text-sm font-bold ${tone}`}>{value}</div>
    </div>
  );
}
