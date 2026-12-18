import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart2, RefreshCw } from 'lucide-react';
import { createChart, CrosshairMode, LineStyle } from 'lightweight-charts';
import { apiRequest } from '../api';

function calculateMovingAverage(candles, period) {
  if (candles.length < period) return [];

  let sum = 0;
  return candles.flatMap((candle, index) => {
    sum += candle.close;
    if (index >= period) sum -= candles[index - period].close;
    return index >= period - 1
      ? [{ time: candle.time, value: sum / period }]
      : [];
  });
}

function calculateVolumeProfile(candles, binCount = 24) {
  if (!candles.length) return [];

  const lowestPrice = Math.min(...candles.map(candle => candle.low));
  const highestPrice = Math.max(...candles.map(candle => candle.high));
  if (highestPrice <= lowestPrice) {
    return [{ price: lowestPrice, volume: candles.reduce((sum, candle) => sum + candle.volume, 0) }];
  }

  const binSize = (highestPrice - lowestPrice) / binCount;
  const bins = Array.from({ length: binCount }, (_, index) => ({
    lower: lowestPrice + index * binSize,
    upper: lowestPrice + (index + 1) * binSize,
    price: lowestPrice + (index + 0.5) * binSize,
    volume: 0
  }));

  candles.forEach(candle => {
    const candleRange = candle.high - candle.low;
    if (candleRange <= 0) {
      const index = Math.min(binCount - 1, Math.floor((candle.close - lowestPrice) / binSize));
      bins[Math.max(0, index)].volume += candle.volume;
      return;
    }

    bins.forEach(bin => {
      const overlap = Math.max(0, Math.min(candle.high, bin.upper) - Math.max(candle.low, bin.lower));
      if (overlap > 0) bin.volume += candle.volume * overlap / candleRange;
    });
  });

  return bins.map(({ price, volume }) => ({ price, volume }));
}

function getEntryRange(signal) {
  const parsedPrices = signal?.entryZone?.match(/[\d,.]+/g)?.map(value => Number(value.replace(/,/g, '')));
  if (parsedPrices?.length >= 2 && parsedPrices.slice(0, 2).every(price => Number.isFinite(price) && price > 0)) {
    return {
      low: Math.min(parsedPrices[0], parsedPrices[1]),
      high: Math.max(parsedPrices[0], parsedPrices[1])
    };
  }

  const currentPrice = Number(signal?.currentPrice);
  return Number.isFinite(currentPrice) && currentPrice > 0
    ? { low: currentPrice, high: currentPrice }
    : null;
}

export default function ChartSection({ symbol, signal, marketDataStatus }) {
  const [timeframe, setTimeframe] = useState('4h');
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const [hoverData, setHoverData] = useState(null);
  const candlesQuery = useQuery({
    queryKey: ['candles', symbol, timeframe],
    queryFn: () => apiRequest(`/api/market/klines?symbol=${symbol}&interval=${timeframe}&limit=100`),
    refetchInterval: 30 * 1000
  });
  const candles = candlesQuery.data || [];
  const loading = candlesQuery.isLoading;
  const isActionable = signal?.direction === 'LONG' || signal?.direction === 'SHORT';
  const entryRange = useMemo(() => isActionable ? getEntryRange(signal) : null, [isActionable, signal]);
  const entryPrice = entryRange ? (entryRange.low + entryRange.high) / 2 : null;
  const tradeLevels = useMemo(() => isActionable && entryPrice !== null
    ? [
      { price: entryPrice, title: signal.direction === 'LONG' ? 'BUY ENTRY' : 'SELL ENTRY', color: '#f5c451', lineWidth: 2, lineStyle: LineStyle.Solid },
      { price: Number(signal.stopLoss), title: 'STOP LOSS', color: '#ef6674', lineWidth: 1, lineStyle: LineStyle.Dashed },
      { price: Number(signal.takeProfit1), title: 'TP 1', color: '#38bda5', lineWidth: 1, lineStyle: LineStyle.Dashed },
      { price: Number(signal.takeProfit2), title: 'TP 2', color: '#38bda5', lineWidth: 1, lineStyle: LineStyle.Dashed },
      { price: Number(signal.takeProfit3), title: 'TP 3', color: '#38bda5', lineWidth: 1, lineStyle: LineStyle.Dashed }
    ].filter(level => Number.isFinite(level.price) && level.price > 0)
    : [], [entryPrice, isActionable, signal]);

  const latest = candles[candles.length - 1];
  const rangeHigh = candles.length ? Math.max(...candles.map(candle => candle.high)) : 0;
  const rangeLow = candles.length ? Math.min(...candles.map(candle => candle.low)) : 0;
  const positiveCount = candles.filter(candle => candle.close >= candle.open).length;
  const recentCandles = candles.slice(-15);
  const support = recentCandles.length ? Math.min(...recentCandles.map(candle => candle.low)) : null;
  const resistance = recentCandles.length ? Math.max(...recentCandles.map(candle => candle.high)) : null;
  const volumeProfile = useMemo(() => calculateVolumeProfile(candles), [candles]);
  const candleFeed = marketDataStatus?.candles?.[timeframe];
  const feedLabel = candleFeed?.status === 'live'
    ? 'LIVE BINANCE'
    : candleFeed?.status === 'fallback'
      ? 'FALLBACK DATA'
      : candleFeed?.status === 'stale'
        ? 'STALE DATA'
        : 'SOURCE UNKNOWN';
  const feedColor = candleFeed?.status === 'live'
    ? 'bg-emerald-400'
    : candleFeed?.status === 'fallback' || candleFeed?.status === 'stale'
      ? 'bg-amber-400'
      : 'bg-[#777f8d]';
  const pointOfControl = useMemo(() => volumeProfile.reduce(
    (largest, bin) => bin.volume > (largest?.volume ?? -1) ? bin : largest,
    null
  ), [volumeProfile]);

  useEffect(() => {
    if (!chartContainerRef.current || loading || candles.length === 0) return;

    const chart = createChart(chartContainerRef.current, {
      width: chartContainerRef.current.clientWidth,
      height: 520,
      layout: {
        background: { color: '#11141a' },
        textColor: '#8d95a5',
        fontFamily: 'DM Mono, monospace',
        fontSize: 11
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.035)' },
        horzLines: { color: 'rgba(255,255,255,0.035)' }
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#f5c451', labelBackgroundColor: '#f5c451' },
        horzLine: { color: '#f5c451', labelBackgroundColor: '#f5c451' }
      },
      rightPriceScale: {
        borderColor: 'rgba(255,255,255,0.075)',
        scaleMargins: { top: 0.08, bottom: 0.22 }
      },
      timeScale: {
        borderColor: 'rgba(255,255,255,0.075)',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
        barSpacing: timeframe === '3m' ? 6 : 9
      },
      handleScale: { axisPressedMouseMove: true },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false }
    });

    chartRef.current = chart;

    const levelCandles = candles.slice(-15);
    const supportLevel = Math.min(...levelCandles.map(candle => candle.low));
    const resistanceLevel = Math.max(...levelCandles.map(candle => candle.high));
    const visiblePriceLevels = [supportLevel, resistanceLevel, ...tradeLevels.map(level => level.price)];
    const candleSeries = chart.addCandlestickSeries({
      upColor: '#38bda5',
      downColor: '#ef6674',
      borderVisible: false,
      wickUpColor: '#38bda5',
      wickDownColor: '#ef6674',
      priceLineColor: '#f5c451',
      priceLineStyle: 2,
      autoscaleInfoProvider: baseImplementation => {
        const info = baseImplementation();
        if (!info) return null;
        return {
          ...info,
          priceRange: {
            minValue: Math.min(info.priceRange.minValue, ...visiblePriceLevels),
            maxValue: Math.max(info.priceRange.maxValue, ...visiblePriceLevels)
          }
        };
      }
    });

    candleSeries.setData(candles.map(candle => ({
      time: candle.time,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close
    })));

    candleSeries.createPriceLine({
      price: supportLevel,
      color: '#38bda5',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'SUPPORT'
    });
    candleSeries.createPriceLine({
      price: resistanceLevel,
      color: '#ef6674',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'RESISTANCE'
    });
    tradeLevels.forEach(level => candleSeries.createPriceLine({
      price: level.price,
      color: level.color,
      lineWidth: level.lineWidth,
      lineStyle: level.lineStyle,
      axisLabelVisible: true,
      title: level.title
    }));
    if (isActionable && candles.length) {
      const isLong = signal.direction === 'LONG';
      candleSeries.setMarkers([{
        time: candles[candles.length - 1].time,
        position: isLong ? 'belowBar' : 'aboveBar',
        color: isLong ? '#38bda5' : '#ef6674',
        shape: isLong ? 'arrowUp' : 'arrowDown',
        text: isLong ? 'BUY SIGNAL' : 'SELL SIGNAL'
      }]);
    } else {
      candleSeries.setMarkers([]);
    }

    const volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      color: '#65718a'
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 }
    });
    volumeSeries.setData(candles.map(candle => ({
      time: candle.time,
      value: candle.volume,
      color: candle.close >= candle.open ? 'rgba(56,189,165,0.38)' : 'rgba(239,102,116,0.38)'
    })));

    const sma20Series = chart.addLineSeries({
      color: '#f5c451',
      lineWidth: 2,
      title: 'SMA 20',
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false
    });
    sma20Series.setData(calculateMovingAverage(candles, 20));

    const sma50Series = chart.addLineSeries({
      color: '#65a9ff',
      lineWidth: 2,
      title: 'SMA 50',
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false
    });
    sma50Series.setData(calculateMovingAverage(candles, 50));

    candleSeries.applyOptions({
      lastValueVisible: true,
      priceLineVisible: true
    });

    const handleCrosshairMove = param => {
      if (!param.time) {
        setHoverData(null);
        return;
      }
      const candle = param.seriesData.get(candleSeries);
      if (candle) setHoverData(candle);
    };
    chart.subscribeCrosshairMove(handleCrosshairMove);

    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver(() => {
      chart.applyOptions({ width: chartContainerRef.current?.clientWidth || 0 });
    });
    resizeObserver.observe(chartContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, loading, timeframe, signal, isActionable, tradeLevels]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#777f8d]">Market structure</div>
          <h2 className="text-xl font-extrabold tracking-tight text-white">Price action terminal</h2>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-black/20 p-1">
          {['4h', '15m', '3m'].map(interval => (
            <button
              key={interval}
              onClick={() => setTimeframe(interval)}
              className={`rounded-lg px-4 py-2 text-xs font-bold uppercase transition-all ${
                timeframe === interval
                  ? 'bg-[#f5c451] text-[#17140d]'
                  : 'text-[#8d95a5] hover:bg-white/[0.055] hover:text-white'
              }`}
            >
              {interval}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric label="Latest close" value={latest ? `$${latest.close.toLocaleString()}` : '--'} accent="text-white" />
        <Metric label="Support · 15 bars" value={support !== null ? `$${support.toLocaleString()}` : '--'} accent="text-emerald-400" />
        <Metric label="Resistance · 15 bars" value={resistance !== null ? `$${resistance.toLocaleString()}` : '--'} accent="text-red-400" />
        <Metric label="Period range" value={candles.length ? `$${rangeLow.toLocaleString()} — $${rangeHigh.toLocaleString()}` : '--'} />
        <Metric label="Bullish candles" value={candles.length ? `${positiveCount} / ${candles.length}` : '--'} accent="text-emerald-400" />
      </div>

      {candlesQuery.error && candles.length > 0 && (
        <div role="alert" className="rounded-xl border border-amber-500/20 bg-amber-500/[0.07] px-4 py-3 text-sm text-amber-200">
          Could not refresh candle data; showing the last successful data. {candlesQuery.error.message}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] shadow-[0_16px_50px_rgba(0,0,0,0.16)]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <div className="flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-[#f5c451]" />
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-white">{symbol} · {timeframe} market data</span>
          </div>
          <span className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-[#777f8d]">
            <span className="flex items-center gap-1.5 text-[#f5c451]">
              <span className="h-px w-3 bg-[#f5c451]"></span>
              SMA 20
            </span>
            <span className="flex items-center gap-1.5 text-[#65a9ff]">
              <span className="h-px w-3 bg-[#65a9ff]"></span>
              SMA 50
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${feedColor}`}></span>
              {feedLabel}
            </span>
          </span>
        </div>

        {loading ? (
          <div className="flex h-96 items-center justify-center text-sm text-[#777f8d]">
            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            Loading candles
          </div>
        ) : candlesQuery.error && candles.length === 0 ? (
          <div role="alert" className="p-8 text-center text-sm text-red-300">Could not load candle data: {candlesQuery.error.message}</div>
        ) : (
          <div className="grid gap-3 p-3 xl:grid-cols-[minmax(0,1fr)_230px]">
            <div className="relative min-w-0">
              <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-[#11141a]/80 px-3 py-2 font-mono text-[10px] backdrop-blur-sm">
                {hoverData ? (
                  <>
                    <span className="text-[#777f8d]">O <b className="text-white">{hoverData.open.toLocaleString()}</b></span>
                    <span className="text-[#777f8d]">H <b className="text-emerald-400">{hoverData.high.toLocaleString()}</b></span>
                    <span className="text-[#777f8d]">L <b className="text-red-400">{hoverData.low.toLocaleString()}</b></span>
                    <span className="text-[#777f8d]">C <b className={hoverData.close >= hoverData.open ? 'text-emerald-400' : 'text-red-400'}>{hoverData.close.toLocaleString()}</b></span>
                  </>
                ) : latest ? (
                  <>
                    <span className="text-[#777f8d]">O <b className="text-white">{latest.open.toLocaleString()}</b></span>
                    <span className="text-[#777f8d]">H <b className="text-emerald-400">{latest.high.toLocaleString()}</b></span>
                    <span className="text-[#777f8d]">L <b className="text-red-400">{latest.low.toLocaleString()}</b></span>
                    <span className="text-[#777f8d]">C <b className={latest.close >= latest.open ? 'text-emerald-400' : 'text-red-400'}>{latest.close.toLocaleString()}</b></span>
                  </>
                ) : null}
              </div>
              <div className="pointer-events-none absolute right-3 top-3 z-10 flex flex-col gap-1 rounded-lg bg-[#11141a]/80 px-3 py-2 text-[10px] font-semibold backdrop-blur-sm">
                <span className="flex items-center gap-2 text-emerald-400">
                  <span className="h-px w-4 border-t border-dashed border-emerald-400"></span>
                  Support {support !== null ? `$${support.toLocaleString()}` : '--'}
                </span>
                <span className="flex items-center gap-2 text-red-400">
                  <span className="h-px w-4 border-t border-dashed border-red-400"></span>
                  Resistance {resistance !== null ? `$${resistance.toLocaleString()}` : '--'}
                </span>
                {isActionable && entryRange ? (
                  <>
                    <span className={signal.direction === 'LONG' ? 'text-emerald-400' : 'text-red-400'}>
                      {signal.direction === 'LONG' ? 'BUY' : 'SELL'} zone ${entryRange.low.toLocaleString()} – ${entryRange.high.toLocaleString()}
                    </span>
                    <span className="text-red-400">Stop ${Number(signal.stopLoss).toLocaleString()}</span>
                    <span className="text-emerald-400">
                      Targets ${Number(signal.takeProfit1).toLocaleString()} · ${Number(signal.takeProfit2).toLocaleString()} · ${Number(signal.takeProfit3).toLocaleString()}
                    </span>
                  </>
                ) : (
                  <span className="text-[#a7adba]">WAIT · no active buy/sell setup</span>
                )}
                <span className="mt-1 border-t border-white/[0.08] pt-1 text-[9px] font-normal text-[#777f8d]">
                  Signal only · no orders executed
                </span>
              </div>
              <div ref={chartContainerRef} className="h-[520px] w-full" />
            </div>
            <VolumeProfile bins={volumeProfile} pointOfControl={pointOfControl} candleCount={candles.length} symbol={symbol} />
          </div>
        )}
      </div>
    </div>
  );
}

function VolumeProfile({ bins, pointOfControl, candleCount, symbol }) {
  const maxVolume = bins.reduce((largest, bin) => Math.max(largest, bin.volume), 0);

  return (
    <aside className="flex h-[520px] min-w-0 flex-col rounded-xl border border-white/[0.06] bg-black/20 p-3">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[10px] font-bold uppercase tracking-[0.12em] text-white">Volume profile</h3>
          <p className="mt-1 text-[9px] text-[#777f8d]">Estimated {symbol.replace('USDT', '')} volume by price · {candleCount} candles</p>
        </div>
        {pointOfControl && (
          <div className="text-right">
            <div className="text-[8px] uppercase tracking-wider text-[#777f8d]">POC</div>
            <div className="font-mono text-[10px] font-bold text-[#f5c451]">${pointOfControl.price.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
        {[...bins].reverse().map((bin, index) => {
          const isPointOfControl = bin === pointOfControl;
          const width = maxVolume > 0 ? Math.max(2, bin.volume / maxVolume * 100) : 0;
          return (
            <div
              key={`${bin.price}-${index}`}
              className="grid min-h-0 flex-1 grid-cols-[54px_1fr] items-center gap-2"
              title={`$${bin.price.toLocaleString(undefined, { maximumFractionDigits: 2 })} · ${bin.volume.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${symbol.replace('USDT', '')}`}
            >
              <span className={`truncate text-right font-mono text-[8px] ${isPointOfControl ? 'font-bold text-[#f5c451]' : 'text-[#777f8d]'}`}>
                ${bin.price.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </span>
              <div className="h-[70%] rounded-r-sm bg-white/[0.025]">
                <div
                  className={`h-full rounded-r-sm ${isPointOfControl ? 'bg-[#f5c451]/75' : 'bg-[#65a9ff]/45'}`}
                  style={{ width: `${width}%` }}
                />
              </div>
            </div>
          );
        })}
        {!bins.length && <div className="m-auto text-xs text-[#777f8d]">Waiting for candle data</div>}
      </div>
    </aside>
  );
}

function Metric({ label, value, accent = 'text-[#cbd0d8]' }) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[rgba(20,23,29,0.92)] p-4">
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#777f8d]">{label}</div>
      <div className={`mt-2 font-mono text-sm font-bold ${accent}`}>{value}</div>
    </div>
  );
}
