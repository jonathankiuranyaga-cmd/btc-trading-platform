import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Newspaper, MessageCircle, ExternalLink, Filter } from 'lucide-react';
import { apiRequest } from '../api';

export default function NewsXFeed() {
  const [filter, setFilter] = useState('ALL');
  const feedQuery = useQuery({
    queryKey: ['news-feed'],
    queryFn: async () => {
      const [news, analysis, tweets, socialAnalysis] = await Promise.all([
        apiRequest('/api/news'),
        apiRequest('/api/news/analysis'),
        apiRequest('/api/tweets'),
        apiRequest('/api/social/analysis')
      ]);
      return { news, analysis, tweets, socialAnalysis };
    },
    refetchInterval: 5 * 60 * 1000
  });
  const news = feedQuery.data?.news || [];
  const tweets = feedQuery.data?.tweets || [];
  const analysis = feedQuery.data?.analysis;
  const socialAnalysis = feedQuery.data?.socialAnalysis;

  const filteredNews = filter === 'ALL' ? news : news.filter(n => n.sentiment === filter);
  const filteredTweets = filter === 'ALL' ? tweets : tweets.filter(t => t.sentiment === filter);
  const status = analysis?.status || 'loading';
  const statusLabel = status === 'live' ? 'LIVE RSS' : status === 'stale' ? 'STALE CACHE' : status.toUpperCase();
  const analysisLabel = analysis?.aiStatus === 'active'
    ? 'OPENAI ACTIVE'
    : analysis?.aiStatus === 'error'
      ? 'AI FALLBACK'
      : 'LOCAL FALLBACK';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between bg-[#181a20] p-4 rounded-xl border border-[#2b313a]">
        <div>
          <h2 className="text-lg font-bold text-white">Crypto News & Social Intelligence</h2>
          <p className="text-xs text-gray-400 mt-1">CoinDesk and Cointelegraph RSS with contextual OpenAI analysis when configured and a transparent local fallback.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {analysis && (
            <span className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${
              analysis.aiStatus === 'active'
                ? 'border-blue-500/20 bg-blue-500/10 text-blue-300'
                : 'border-white/[0.08] bg-black/20 text-[#8d95a5]'
            }`}>{analysisLabel}</span>
          )}
          <span className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${
            status === 'live'
              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
              : status === 'stale'
                ? 'border-amber-500/20 bg-amber-500/10 text-amber-300'
                : 'border-white/[0.08] bg-black/20 text-[#8d95a5]'
          }`}>{statusLabel}</span>
          <Filter className="w-4 h-4 text-gray-400" />
          {['ALL', 'BULLISH', 'BEARISH', 'NEUTRAL'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filter === f
                  ? 'bg-[#f0b90b] text-[#181a20]'
                  : 'bg-[#0b0e11] text-gray-400 hover:text-white border border-[#2b313a]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {feedQuery.error && (
        <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
          Could not refresh news and social feeds: {feedQuery.error.message}
        </div>
      )}
      {feedQuery.isLoading && <div className="text-sm text-[#8d95a5]">Loading news and social feeds…</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h3 className="text-md font-bold text-white flex items-center gap-2">
            <Newspaper className="w-5 h-5 text-[#f0b90b]" />
            Crypto & Macro Headlines
          </h3>
          {analysis && (
            <div className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-4 text-xs text-gray-300">
              <span className="font-bold text-white">24h sentiment:</span>{' '}
              <span className={analysis.sentiment === 'BULLISH' ? 'text-emerald-400' : analysis.sentiment === 'BEARISH' ? 'text-red-400' : 'text-[#a7adba]'}>
                {analysis.sentiment}
              </span>
              <span className="mx-2 text-[#555d6b]">·</span>
              {analysis.articlesAnalyzed} recent headlines analyzed
              <span className="mt-1 block text-[10px] text-[#777f8d]">
                {analysis.reasoning} {analysis.method}. Headlines and excerpts are not independently fact-checked.
              </span>
            </div>
          )}
          <div className="space-y-4">
            {filteredNews.map((item) => (
              <div key={item.id} className="bg-[#181a20] border border-[#2b313a] rounded-xl p-5 shadow-lg space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="bg-[#0b0e11] px-2.5 py-1 rounded border border-[#2b313a] text-gray-300 font-semibold">{item.source}</span>
                  <span className={`px-2 py-0.5 rounded font-bold ${
                    item.sentiment === 'BULLISH' ? 'bg-green-500/20 text-green-400' : item.sentiment === 'BEARISH' ? 'bg-red-500/20 text-red-400' : 'bg-gray-500/20 text-gray-300'
                  }`}>
                    {item.sentiment} · score {item.sentimentScore > 0 ? '+' : ''}{item.sentimentScore}
                  </span>
                </div>
                <h4 className="font-bold text-white text-md">
                  {item.url ? (
                    <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1.5 hover:text-[#f5c451]">
                      {item.title}<ExternalLink className="mt-1 h-3 w-3 shrink-0" />
                    </a>
                  ) : item.title}
                </h4>
                <p className="text-sm text-gray-300 leading-relaxed">{item.summary}</p>
                <div className="bg-[#0b0e11] p-3 rounded-lg border border-[#2b313a] text-xs text-gray-400">
                  <span className="text-[#f0b90b] font-semibold">Headline estimate:</span> {item.impact}
                </div>
                <div className="text-[10px] text-[#777f8d]">
                  {item.timestamp ? new Date(item.timestamp).toLocaleString() : 'Publication time unavailable'}
                </div>
              </div>
            ))}
            {!filteredNews.length && (
              <div className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 text-sm text-[#8d95a5]">
                {status === 'loading' ? 'Loading headlines…' : 'No live headlines available from the configured RSS feeds.'}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
          <h3 className="text-md font-bold text-white flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#f0b90b]" />
            X Social Feed
          </h3>
          {socialAnalysis && (
            <span className="text-[10px] text-[#8d95a5]">
              {socialAnalysis.status === 'live'
                ? `${socialAnalysis.tweetsAnalyzed} recent posts · ${socialAnalysis.sentiment}`
                : socialAnalysis.status === 'error'
                  ? 'X API request failed'
                  : 'X API not configured'}
            </span>
          )}
          </div>
          <div className="space-y-4">
            {filteredTweets.map((tweet) => (
              <div key={tweet.id} className="bg-[#181a20] border border-[#2b313a] rounded-xl p-5 shadow-lg space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-white">{tweet.name}</span>
                    <span className="text-gray-400">{tweet.author}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded font-bold ${
                    tweet.sentiment === 'BULLISH' ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-300'
                  }`}>
                    {tweet.sentiment}
                  </span>
                </div>
                <p className="text-sm text-gray-300 leading-relaxed">
                  <a href={tweet.url} target="_blank" rel="noreferrer" className="hover:text-[#f5c451]">
                    "{tweet.content}"
                  </a>
                </p>
                <div className="bg-[#0b0e11] p-3 rounded-lg border border-[#2b313a] text-xs text-gray-400">
                  <span className="text-[#f0b90b] font-semibold">Potential BTC Impact:</span> {tweet.impact}
                </div>
              </div>
            ))}
            {!filteredTweets.length && (
              <div className="rounded-xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 text-sm text-[#8d95a5]">
                {socialAnalysis?.status === 'error'
                  ? 'X could not return posts. Check that the bearer token has recent-search API access.'
                  : 'X API is not configured. Run the backend X setup script to connect. Social sentiment is excluded from signals until at least 10 posts are available.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
