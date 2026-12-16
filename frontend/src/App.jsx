import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import MarketOverview from './components/MarketOverview';
import ChartSection from './components/ChartSection';
import TradeSignals from './components/TradeSignals';
import NewsXFeed from './components/NewsXFeed';
import RiskCalculator from './components/RiskCalculator';
import BacktestView from './components/BacktestView';
import AlertSettings from './components/AlertSettings';
import AIChatAssistant from './components/AIChatAssistant';
import DataQualityPanel from './components/DataQualityPanel';
import PaperTradeJournal from './components/PaperTradeJournal';

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [ticker, setTicker] = useState(null);
  const [signal, setSignal] = useState(null);
  const [marketDataStatus, setMarketDataStatus] = useState(null);
  const [marketDataStatusError, setMarketDataStatusError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const refreshData = () => {
      Promise.all([
        fetch('/api/market/ticker?symbol=BTCUSDT').then(res => res.json()),
        fetch('/api/signals/latest?symbol=BTCUSDT').then(res => res.json())
      ])
        .then(([tickerData, signalData]) => {
          setTicker(tickerData);
          setSignal(signalData);
          setLoading(false);
        })
        .catch(err => {
          console.error("Error loading application data:", err);
          setLoading(false);
        });
    };

    refreshData();
    const refreshInterval = window.setInterval(refreshData, 5 * 60 * 1000);
    return () => window.clearInterval(refreshInterval);
  }, []);

  useEffect(() => {
    let active = true;
    const refreshStatus = () => {
      fetch('/api/market/status?symbol=BTCUSDT')
        .then(response => {
          if (!response.ok) throw new Error(`Market status request failed (${response.status})`);
          return response.json();
        })
        .then(status => {
          if (active) {
            setMarketDataStatus(status);
            setMarketDataStatusError(null);
          }
        })
        .catch(error => {
          console.error('Error loading market data status:', error);
          if (active) {
            setMarketDataStatus(null);
            setMarketDataStatusError(error.message);
          }
        });
    };

    refreshStatus();
    const statusInterval = window.setInterval(refreshStatus, 30 * 1000);
    return () => {
      active = false;
      window.clearInterval(statusInterval);
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090b0f] flex items-center justify-center text-white">
        <div className="text-center space-y-5">
          <div className="relative mx-auto h-14 w-14">
            <div className="absolute inset-0 rounded-full border border-[#f5c451]/20"></div>
            <div className="absolute inset-2 rounded-full border-2 border-[#f5c451] border-t-transparent animate-spin"></div>
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">Initializing BTC Intelligence</div>
            <div className="mt-1 text-xs text-[#8d95a5]">Connecting market and analysis feeds</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-[#eaecef] flex flex-col">
      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} marketDataStatus={marketDataStatus} />

      <main className="flex-1 w-full px-4 py-5 md:px-6 md:py-6 lg:px-8">
        <div className="mx-auto max-w-[1500px]">
        <DataQualityPanel status={marketDataStatus} error={marketDataStatusError} />
        {activeTab === 'overview' && <MarketOverview ticker={ticker} signal={signal} marketDataStatus={marketDataStatus} />}
        {activeTab === 'charts' && <ChartSection signal={signal} marketDataStatus={marketDataStatus} />}
        {activeTab === 'signals' && <TradeSignals signal={signal} />}
        {activeTab === 'journal' && <PaperTradeJournal />}
        {activeTab === 'news' && <NewsXFeed />}
        {activeTab === 'risk' && <RiskCalculator currentPrice={ticker?.price} signal={signal} />}
        {activeTab === 'backtest' && <BacktestView />}
        {activeTab === 'alerts' && <AlertSettings />}
        {activeTab === 'chat' && <AIChatAssistant />}
        </div>
      </main>
    </div>
  );
}

