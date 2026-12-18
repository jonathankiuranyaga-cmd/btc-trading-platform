import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
import { apiRequest } from './api';
import { getInitialSymbol } from './marketSymbols';

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [symbol, setSymbol] = useState(getInitialSymbol);
  const queryClient = useQueryClient();
  const tickerQuery = useQuery({
    queryKey: ['ticker', symbol],
    queryFn: () => apiRequest(`/api/market/ticker?symbol=${symbol}`),
    refetchInterval: 15 * 1000
  });
  const signalQuery = useQuery({
    queryKey: ['signal', symbol],
    queryFn: () => apiRequest(`/api/signals/latest?symbol=${symbol}`),
    refetchInterval: 60 * 1000
  });
  const statusQuery = useQuery({
    queryKey: ['market-status', symbol],
    queryFn: () => apiRequest(`/api/market/status?symbol=${symbol}`),
    refetchInterval: 30 * 1000
  });
  const ticker = tickerQuery.data;
  const signal = signalQuery.data;
  const marketDataStatus = statusQuery.data;
  const marketDataStatusError = statusQuery.error?.message || null;
  const loading = tickerQuery.isLoading || signalQuery.isLoading;
  const isRefreshing = tickerQuery.isFetching || signalQuery.isFetching || statusQuery.isFetching;
  const refreshMarketData = async () => {
    await Promise.all([
      tickerQuery.refetch(),
      signalQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: ['candles', symbol] })
    ]);
    await statusQuery.refetch();
  };
  const refreshErrors = [
    { label: 'Ticker', query: tickerQuery },
    { label: 'Signal', query: signalQuery }
  ].filter(({ query }) => query.error);

  const changeSymbol = nextSymbol => {
    window.localStorage.setItem('selectedSymbol', nextSymbol);
    setSymbol(nextSymbol);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090b0f] flex items-center justify-center text-white">
        <div className="text-center space-y-5">
          <div className="relative mx-auto h-14 w-14">
            <div className="absolute inset-0 rounded-full border border-[#f5c451]/20"></div>
            <div className="absolute inset-2 rounded-full border-2 border-[#f5c451] border-t-transparent animate-spin"></div>
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">Initializing Market Intelligence</div>
            <div className="mt-1 text-xs text-[#8d95a5]">Connecting market and analysis feeds</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-[#eaecef] flex flex-col">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        marketDataStatus={marketDataStatus}
        symbol={symbol}
        setSymbol={changeSymbol}
      />

      <main className="flex-1 w-full px-4 py-5 md:px-6 md:py-6 lg:px-8">
        <div className="mx-auto max-w-[1500px]">
        {refreshErrors.length > 0 && (
          <div role="alert" className="mb-4 space-y-1 rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
            {refreshErrors.map(({ label, query }) => (
              <p key={label}>
                {query.data ? `${label} refresh failed; showing the last successful data.` : `Could not load ${label.toLowerCase()} data.`}
                {' '}{query.error.message}
              </p>
            ))}
          </div>
        )}
        <DataQualityPanel
          status={marketDataStatus}
          error={marketDataStatusError}
          lastUpdatedAt={ticker?.timestamp}
          isRefreshing={isRefreshing}
          onRefresh={refreshMarketData}
        />
        {activeTab === 'overview' && (
          <MarketOverview
            ticker={ticker}
            signal={signal}
            marketDataStatus={marketDataStatus}
            loading={tickerQuery.isLoading || signalQuery.isLoading}
            error={refreshErrors.map(({ label, query }) => `${label}: ${query.error.message}`).join(' ')}
          />
        )}
        {activeTab === 'charts' && <ChartSection symbol={symbol} signal={signal} marketDataStatus={marketDataStatus} />}
        {activeTab === 'signals' && <TradeSignals signal={signal} loading={signalQuery.isLoading} error={signalQuery.error?.message} />}
        {activeTab === 'journal' && <PaperTradeJournal />}
        {activeTab === 'news' && <NewsXFeed />}
        {activeTab === 'risk' && <RiskCalculator currentPrice={ticker?.price} signal={signal} />}
        {activeTab === 'backtest' && <BacktestView symbol={symbol} />}
        {activeTab === 'alerts' && <AlertSettings />}
        {activeTab === 'chat' && <AIChatAssistant symbol={symbol} />}
        </div>
      </main>
    </div>
  );
}

