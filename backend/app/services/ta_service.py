import pandas as pd
import numpy as np

class TechnicalAnalysisService:
    def calculate_ema(self, prices: list, period: int):
        s = pd.Series(prices)
        return s.ewm(span=period, adjust=False).mean().tolist()

    def calculate_rsi(self, prices: list, period: int = 14):
        s = pd.Series(prices)
        delta = s.diff()
        gain = (delta.where(delta > 0, 0)).rolling(window=period).mean()
        loss = (-delta.where(delta < 0, 0)).rolling(window=period).mean()
        rs = gain / loss
        rsi = 100 - (100 / (1 + rs))
        return rsi.fillna(50).tolist()

    def calculate_macd(self, prices: list, fast=12, slow=26, signal=9):
        s = pd.Series(prices)
        exp1 = s.ewm(span=fast, adjust=False).mean()
        exp2 = s.ewm(span=slow, adjust=False).mean()
        macd = exp1 - exp2
        signal_line = macd.ewm(span=signal, adjust=False).mean()
        hist = macd - signal_line
        return {
            "macd": macd.fillna(0).tolist(),
            "signal": signal_line.fillna(0).tolist(),
            "histogram": hist.fillna(0).tolist()
        }

    def analyze_market_structure(self, candles: list):
        if not candles or len(candles) < 20:
            return {
                "trend": "SIDEWAYS",
                "bias": "NEUTRAL",
                "support": 90000.0,
                "resistance": 93000.0,
                "bos": False,
                "choch": False,
                "fvg": [],
                "order_blocks": []
            }

        closes = [c["close"] for c in candles]
        highs = [c["high"] for c in candles]
        lows = [c["low"] for c in candles]

        ema_50 = self.calculate_ema(closes, 50)
        ema_200 = self.calculate_ema(closes, 200)
        rsi = self.calculate_rsi(closes, 14)

        current_close = closes[-1]
        e50 = ema_50[-1]
        e200 = ema_200[-1]
        curr_rsi = rsi[-1]

        # Determine trend based on price vs EMA & recent swings
        recent_high = max(highs[-10:])
        recent_low = min(lows[-10:])
        older_high = max(highs[-20:-10])
        older_low = min(lows[-20:-10])

        trend = "SIDEWAYS"
        bias = "NEUTRAL"

        if current_close > e50 and e50 > e200:
            if recent_high > older_high and recent_low > older_low:
                trend = "STRONG BULLISH"
                bias = "LONG"
            else:
                trend = "WEAK BULLISH"
                bias = "LONG"
        elif current_close < e50 and e50 < e200:
            if recent_high < older_high and recent_low < older_low:
                trend = "STRONG BEARISH"
                bias = "SHORT"
            else:
                trend = "WEAK BEARISH"
                bias = "SHORT"
        else:
            trend = "CONSOLIDATION"
            bias = "NEUTRAL"

        support = round(min(lows[-15:]), 2)
        resistance = round(max(highs[-15:]), 2)

        # Identify Fair Value Gaps (FVG) and Order Blocks
        fvgs = []
        for i in range(2, len(candles)):
            # Bullish FVG: candle[i-2].high < candle[i].low
            if candles[i-2]["high"] < candles[i]["low"]:
                fvgs.append({
                    "type": "BULLISH FVG",
                    "zone_low": candles[i-2]["high"],
                    "zone_high": candles[i]["low"],
                    "time": candles[i]["time"]
                })
            # Bearish FVG: candle[i-2].low > candle[i].high
            elif candles[i-2]["low"] > candles[i]["high"]:
                fvgs.append({
                    "type": "BEARISH FVG",
                    "zone_low": candles[i]["high"],
                    "zone_high": candles[i-2]["low"],
                    "time": candles[i]["time"]
                })

        return {
            "trend": trend,
            "bias": bias,
            "current_price": current_close,
            "support": support,
            "resistance": resistance,
            "rsi": round(curr_rsi, 2),
            "ema_50": round(e50, 2),
            "ema_200": round(e200, 2),
            "bos": recent_high > older_high or recent_low < older_low,
            "choch": (trend.startswith("STRONG") and curr_rsi > 55) or (trend.startswith("BEARISH") and curr_rsi < 45),
            "fvg": fvgs[-3:] if fvgs else [],
            "order_blocks": [
                {"type": "BULLISH OB", "price": support},
                {"type": "BEARISH OB", "price": resistance}
            ]
        }

ta_service = TechnicalAnalysisService()
