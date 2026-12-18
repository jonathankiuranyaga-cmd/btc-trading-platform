import React from 'react';
import { AlertTriangle, CheckCircle2, CircleHelp, RefreshCw } from 'lucide-react';

const statusStyles = {
  live: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  stale: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
  fallback: 'border-red-500/20 bg-red-500/10 text-red-300',
  unknown: 'border-white/[0.08] bg-white/[0.04] text-[#a7adba]'
};

function getAgeLabel(timestamp) {
  if (!timestamp) return 'No request yet';
  const ageSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (ageSeconds < 60) return `${ageSeconds}s ago`;
  if (ageSeconds < 3600) return `${Math.floor(ageSeconds / 60)}m ago`;
  return `${Math.floor(ageSeconds / 3600)}h ago`;
}

function FeedCard({ label, feed }) {
  const status = feed?.status || 'unknown';
  const Icon = status === 'live' ? CheckCircle2 : status === 'unknown' ? CircleHelp : AlertTriangle;

  return (
    <div className="min-w-0 rounded-xl border border-white/[0.06] bg-black/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-bold text-white">{label}</span>
        <span className={`flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[9px] font-extrabold uppercase ${statusStyles[status] || statusStyles.unknown}`}>
          <Icon className="h-3 w-3" />
          {status}
        </span>
      </div>
      <div className="mt-2 truncate text-[10px] text-[#a7adba]">{feed?.source || 'Checking feed…'}</div>
      <div className="mt-1 text-[9px] text-[#777f8d]">
        Attempt: {getAgeLabel(feed?.lastAttemptAt)}
        {feed?.lastSuccessAt ? ` · Last live: ${getAgeLabel(feed.lastSuccessAt)}` : ''}
      </div>
      {feed?.lastError && (
        <div className="mt-2 line-clamp-2 break-words text-[9px] text-red-300" title={feed.lastError}>
          {feed.lastError}
        </div>
      )}
    </div>
  );
}

export default function DataQualityPanel({ status, error, lastUpdatedAt, isRefreshing, onRefresh }) {
  const feeds = [
    { label: 'Price ticker', feed: status?.ticker },
    ...Object.entries(status?.candles || {}).map(([interval, feed]) => ({
      label: `${interval} candles`,
      feed
    }))
  ];
  const hasFallback = feeds.some(({ feed }) => feed?.status === 'fallback');
  const hasStale = feeds.some(({ feed }) => feed?.status === 'stale');

  return (
    <section className="mb-5 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-4 md:p-5" aria-label="Market data quality">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-white">Market data quality</h2>
          <p className="mt-1 text-[10px] text-[#777f8d]">
            Status checked {status?.checkedAt ? getAgeLabel(status.checkedAt) : 'pending'}
          </p>
          <p className="mt-1 text-[10px] text-[#777f8d]">
            Price response {lastUpdatedAt ? `received ${getAgeLabel(lastUpdatedAt)}` : 'not received yet'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-[10px] font-bold text-white transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing…' : 'Refresh market'}
          </button>
          {error ? (
            <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/[0.07] px-3 py-2 text-[10px] font-semibold text-red-300">
              Unable to read market data status: {error}
            </p>
          ) : hasFallback ? (
            <p className="rounded-lg border border-red-500/20 bg-red-500/[0.07] px-3 py-2 text-[10px] font-semibold text-red-300">
              Fallback data active — do not treat it as a live market signal.
            </p>
          ) : hasStale ? (
            <p className="rounded-lg border border-amber-500/20 bg-amber-500/[0.07] px-3 py-2 text-[10px] font-semibold text-amber-300">
              One or more market feeds are stale.
            </p>
          ) : null}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {feeds.map(({ label, feed }) => <FeedCard key={label} label={label} feed={feed} />)}
      </div>
    </section>
  );
}
