from datetime import datetime, timezone
import time

from fastapi import APIRouter, HTTPException

from app.services.binance_service import binance_service
from app.services.ta_service import ta_service


router = APIRouter(prefix="/api/backtest", tags=["backtest"])

_CANDLE_INTERVAL_SECONDS = 4 * 60 * 60
_EMA_PERIOD = 20
_RSI_PERIOD = 14
_WARMUP_BARS = 25
_TAKER_FEE_PER_SIDE = 0.0005
_SLIPPAGE_PER_SIDE = 0.0002
_TAKE_PROFIT_PERCENT = 2.0
_STOP_LOSS_PERCENT = 1.0


def _resolve_exit(direction, entry_price, candle):
    take_profit = entry_price * (
        1 + _TAKE_PROFIT_PERCENT / 100
        if direction == "LONG"
        else 1 - _TAKE_PROFIT_PERCENT / 100
    )
    stop_loss = entry_price * (
        1 - _STOP_LOSS_PERCENT / 100
        if direction == "LONG"
        else 1 + _STOP_LOSS_PERCENT / 100
    )

    if direction == "LONG":
        stop_hit = candle["low"] <= stop_loss
        target_hit = candle["high"] >= take_profit
        if stop_hit:
            return min(candle["open"], stop_loss), "STOP_LOSS_AMBIGUOUS" if target_hit else "STOP_LOSS"
        if target_hit:
            return take_profit, "TAKE_PROFIT"
    else:
        stop_hit = candle["high"] >= stop_loss
        target_hit = candle["low"] <= take_profit
        if stop_hit:
            return max(candle["open"], stop_loss), "STOP_LOSS_AMBIGUOUS" if target_hit else "STOP_LOSS"
        if target_hit:
            return take_profit, "TAKE_PROFIT"

    return candle["close"], "BAR_CLOSE"


def _returns_after_costs(direction, entry_price, exit_price):
    sign = 1 if direction == "LONG" else -1
    entry_fill = entry_price * (1 + sign * _SLIPPAGE_PER_SIDE)
    exit_fill = exit_price * (1 - sign * _SLIPPAGE_PER_SIDE)
    gross_return = sign * (exit_price - entry_price) / entry_price * 100
    trading_fees = _TAKER_FEE_PER_SIDE * (entry_fill + exit_fill) / entry_fill * 100
    net_return = sign * (exit_fill - entry_fill) / entry_fill * 100 - trading_fees
    return round(gross_return, 4), round(net_return, 4)


def _regime_at(index, closes, ema):
    slope_base = ema[index - 5]
    slope_percent = (ema[index] - slope_base) / slope_base * 100 if slope_base else 0
    if closes[index] > ema[index] and slope_percent >= 0.25:
        return "Uptrend"
    if closes[index] < ema[index] and slope_percent <= -0.25:
        return "Downtrend"
    return "Range / mixed"


def _simulate_trades(candles, ema, rsi, start_index, end_index):
    closes = [candle["close"] for candle in candles]
    volumes = [candle["volume"] for candle in candles]
    trades = []

    for index in range(max(_WARMUP_BARS, start_index), min(end_index, len(candles) - 1)):
        average_volume = sum(volumes[index - 10:index]) / 10
        has_volume_confirmation = volumes[index] >= average_volume * 0.9
        is_uptrend = closes[index] > ema[index]
        is_downtrend = closes[index] < ema[index]

        if not has_volume_confirmation:
            continue
        if is_uptrend and rsi[index] < 68:
            direction = "LONG"
        elif is_downtrend and rsi[index] > 32:
            direction = "SHORT"
        else:
            continue

        entry_candle = candles[index + 1]
        entry_price = entry_candle["open"]
        if entry_price <= 0:
            continue
        exit_price, exit_reason = _resolve_exit(direction, entry_price, entry_candle)
        gross_return, net_return = _returns_after_costs(direction, entry_price, exit_price)
        trades.append({
            "direction": direction,
            "condition": _regime_at(index, closes, ema),
            "entryTime": datetime.fromtimestamp(entry_candle["time"], timezone.utc).isoformat(),
            "exitTime": datetime.fromtimestamp(entry_candle["time"] + _CANDLE_INTERVAL_SECONDS, timezone.utc).isoformat(),
            "entryPrice": round(entry_price, 2),
            "exitPrice": round(exit_price, 2),
            "grossReturnPercentage": gross_return,
            "netReturnPercentage": net_return,
            "outcome": "WIN" if net_return > 0 else "LOSS" if net_return < 0 else "BREAKEVEN",
            "exitReason": exit_reason
        })

    return trades


def _metrics(trades):
    returns = [trade["netReturnPercentage"] for trade in trades]
    wins = [value for value in returns if value > 0]
    losses = [value for value in returns if value < 0]
    equity = 1.0
    peak_equity = equity
    max_drawdown = 0.0

    for value in returns:
        equity *= 1 + value / 100
        peak_equity = max(peak_equity, equity)
        if peak_equity:
            max_drawdown = max(max_drawdown, (peak_equity - equity) / peak_equity * 100)

    gross_profit = sum(wins)
    gross_loss = abs(sum(losses))
    count = len(trades)
    return {
        "totalTrades": count,
        "winningTrades": len(wins),
        "losingTrades": len(losses),
        "breakevenTrades": count - len(wins) - len(losses),
        "winRatePercentage": round(len(wins) / count * 100, 2) if count else None,
        "profitFactor": round(gross_profit / gross_loss, 2) if gross_loss else None,
        "netReturnPercentage": round((equity - 1) * 100, 2),
        "expectancyPercentage": round(sum(returns) / count, 4) if count else None,
        "averageWinPercentage": round(sum(wins) / len(wins), 4) if wins else None,
        "averageLossPercentage": round(sum(losses) / len(losses), 4) if losses else None,
        "maxDrawdownPercentage": round(max_drawdown, 2)
    }


def _condition_breakdown(trades):
    conditions = {}
    for trade in trades:
        group = conditions.setdefault(trade["condition"], [])
        group.append(trade)

    breakdown = []
    for condition, grouped_trades in sorted(conditions.items()):
        metrics = _metrics(grouped_trades)
        breakdown.append({
            "condition": condition,
            "totalTrades": metrics["totalTrades"],
            "winningTrades": metrics["winningTrades"],
            "winRatePercentage": metrics["winRatePercentage"],
            "netReturnPercentage": metrics["netReturnPercentage"],
            "expectancyPercentage": metrics["expectancyPercentage"]
        })
    return breakdown


@router.get("/run")
def run_backtest(symbol: str = "BTCUSDT"):
    candles = binance_service.get_klines(symbol, "4h", 500)
    market_status = binance_service.get_market_data_status(symbol)
    candle_status = market_status.get("candles", {}).get("4h", {})
    if candle_status.get("status") != "live":
        raise HTTPException(
            status_code=503,
            detail="Backtesting requires live Binance candle data; fallback or stale data is not suitable."
        )

    now_seconds = int(time.time())
    candles = [
        candle for candle in candles
        if int(candle["time"]) + _CANDLE_INTERVAL_SECONDS <= now_seconds
    ]
    if len(candles) < 100:
        raise HTTPException(
            status_code=503,
            detail="At least 100 closed 4-hour candles are required for an out-of-sample backtest."
        )

    closes = [candle["close"] for candle in candles]
    ema = ta_service.calculate_ema(closes, _EMA_PERIOD)
    rsi = ta_service.calculate_rsi(closes, _RSI_PERIOD)
    split_index = int(len(candles) * 0.7)
    full_trades = _simulate_trades(candles, ema, rsi, _WARMUP_BARS, len(candles) - 1)
    in_sample_trades = _simulate_trades(candles, ema, rsi, _WARMUP_BARS, split_index - 1)
    out_of_sample_trades = _simulate_trades(candles, ema, rsi, split_index - 1, len(candles) - 1)

    return {
        "symbol": symbol,
        "strategy": "EMA 20 trend + RSI + volume confirmation",
        "timeframe": "4h",
        "dataSource": candle_status.get("source", "Unknown"),
        "history": {
            "candlesAnalyzed": len(candles),
            "startTime": datetime.fromtimestamp(candles[0]["time"], timezone.utc).isoformat(),
            "endTime": datetime.fromtimestamp(candles[-1]["time"], timezone.utc).isoformat(),
            "outOfSampleStartTime": datetime.fromtimestamp(candles[split_index]["time"], timezone.utc).isoformat()
        },
        "assumptions": {
            "feePerSidePercentage": _TAKER_FEE_PER_SIDE * 100,
            "slippagePerSidePercentage": _SLIPPAGE_PER_SIDE * 100,
            "entry": "Next 4-hour candle open",
            "exit": "2% take-profit, 1% stop-loss, or next candle close",
            "ambiguousCandle": "Assume stop-loss occurs first when stop and target are both touched",
            "positionSizing": "One position at a time; returns compounded at 1x exposure",
            "shorting": "Shorts are modeled synthetically; borrow costs, funding, and liquidation are excluded"
        },
        "fullPeriod": _metrics(full_trades),
        "inSample": _metrics(in_sample_trades),
        "outOfSample": _metrics(out_of_sample_trades),
        "performanceByCondition": _condition_breakdown(out_of_sample_trades),
        "recentOutOfSampleTrades": out_of_sample_trades[-20:]
    }
