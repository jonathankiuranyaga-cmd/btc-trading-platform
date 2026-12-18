import React from 'react';
import { Shield, Activity, Radio, Cpu, BarChart2, Newspaper, Calculator, MessageSquare, Bell, History } from 'lucide-react';
import { SUPPORTED_SYMBOLS } from '../marketSymbols';

export default function Navbar({ activeTab, setActiveTab, marketDataStatus, symbol, setSymbol }) {
  const tabs = [
    { id: 'overview', label: 'Dashboard', icon: Activity },
    { id: 'charts', label: 'Multi-Timeframe TA', icon: BarChart2 },
    { id: 'signals', label: 'Trade Signals', icon: Shield },
    { id: 'journal', label: 'Signal Journal', icon: History },
    { id: 'news', label: 'X & News Feed', icon: Newspaper },
    { id: 'risk', label: 'Risk Manager', icon: Calculator },
    { id: 'backtest', label: 'Backtest', icon: BarChart2 },
    { id: 'alerts', label: 'Alerts', icon: Bell },
    { id: 'chat', label: 'AI Assistant', icon: MessageSquare },
  ];
  const tickerStatus = marketDataStatus?.ticker?.status || 'unknown';
  const statusLabel = tickerStatus === 'live' ? 'LIVE' : tickerStatus === 'fallback' ? 'FALLBACK' : tickerStatus.toUpperCase();
  const statusColor = tickerStatus === 'live'
    ? 'bg-emerald-400'
    : tickerStatus === 'fallback' || tickerStatus === 'stale'
      ? 'bg-amber-400'
      : 'bg-[#777f8d]';

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#0d0f13]/90 px-3 backdrop-blur-xl md:px-6">
      <div className="mx-auto flex h-[72px] max-w-[1500px] items-center gap-4">
        <div className="flex min-w-fit items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#f5c451]/20 bg-gradient-to-br from-[#f8d66d] to-[#c9952b] text-[#17140d] shadow-[0_8px_28px_rgba(245,196,81,0.12)]">
            <Cpu className="h-5 w-5" />
          </div>
          <div className="hidden sm:block">
            <h1 className="text-[13px] font-extrabold tracking-[0.16em] text-white">
              BTC <span className="text-[#f5c451]">INTELLIGENCE</span>
            </h1>
            <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-[#777f8d]">
              Quant terminal
            </p>
          </div>
        </div>

        <nav className="flex min-w-0 flex-1 items-center justify-center">
          <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-black/20 p-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`group flex min-w-fit items-center gap-2 rounded-lg px-2.5 py-2 text-[11px] font-bold transition-all duration-200 md:px-3 ${
                isActive
                  ? 'bg-[#f5c451] text-[#17140d] shadow-[0_5px_18px_rgba(245,196,81,0.12)]'
                  : 'text-[#8d95a5] hover:bg-white/[0.055] hover:text-white'
              }`}
              title={tab.label}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden xl:inline">{tab.label}</span>
            </button>
          );
        })}
          </div>
      </nav>

        <div className="flex min-w-fit items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2" title={marketDataStatus?.ticker?.source || 'Checking market data source'}>
          <span className="relative flex h-2 w-2">
            <span className={`absolute inline-flex h-full w-full rounded-full ${statusColor} opacity-30`}></span>
            <span className={`relative inline-flex h-2 w-2 rounded-full ${statusColor}`}></span>
          </span>
          <span className="hidden text-[10px] font-medium text-[#a7adba] sm:inline">{statusLabel}</span>
          <label className="sr-only" htmlFor="market-symbol">Market pair</label>
          <select
            id="market-symbol"
            value={symbol}
            onChange={event => setSymbol(event.target.value)}
            className="max-w-[108px] bg-transparent text-[10px] font-bold text-white outline-none"
          >
            {SUPPORTED_SYMBOLS.map(pair => <option key={pair} value={pair} className="bg-[#0d0f13]">{pair}</option>)}
          </select>
        </div>
      </div>
    </header>
  );
}
