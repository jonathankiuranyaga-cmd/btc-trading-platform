from app.services.binance_service import binance_service
from app.services.ta_service import ta_service
from app.services.news_service import news_service
from app.services.x_service import x_service


class AISignalService:
    @staticmethod
    def _vote(bias):
        if bias == "LONG":
            return 1
        if bias == "SHORT":
            return -1
        return 0

    @staticmethod
    def _news_bias(sentiment):
        if sentiment == "BULLISH":
            return "LONG"
        if sentiment == "BEARISH":
            return "SHORT"
        return "WAIT"

    def generate_signal(self, symbol: str = "BTCUSDT"):
        ticker = binance_service.get_ticker(symbol)
        current_price = ticker["price"]

        candles_4h = binance_service.get_klines(symbol, "4h", 100)
        candles_15m = binance_service.get_klines(symbol, "15m", 100)
        candles_3m = binance_service.get_klines(symbol, "3m", 100)

        ta_4h = ta_service.analyze_market_structure(candles_4h)
        ta_15m = ta_service.analyze_market_structure(candles_15m)
        ta_3m = ta_service.analyze_market_structure(candles_3m)
        news = news_service.get_analysis()
        social = x_service.get_analysis()

        bias_4h = ta_4h["bias"]
        bias_15m = ta_15m["bias"]
        bias_3m = ta_3m["bias"]
        timeframe_aligned = (
            bias_4h in ("LONG", "SHORT")
            and bias_15m == bias_4h
            and bias_3m in (bias_4h, "NEUTRAL")
        )

        news_available = news["status"] == "live" and news["articlesAnalyzed"] >= 3
        news_score = news["score"] if news_available else 0
        social_bias = self._news_bias(social["sentiment"])
        social_available = (
            social["status"] == "live"
            and social["tweetsAnalyzed"] >= social["minimumPostsForSignal"]
        )
        social_score = social["score"] if social_available else 0
        technical_score = (
            2.5 * self._vote(bias_4h)
            + 1.5 * self._vote(bias_15m)
            + 0.75 * self._vote(bias_3m)
        )
        combined_score = technical_score + news_score / 100 * 1.25 + social_score / 100 * 0.5
        news_bias = self._news_bias(news["sentiment"])

        news_conflicts = (
            news_available
            and abs(news_score) >= 40
            and news_bias != bias_4h
        )
        social_conflicts = (
            social_available
            and abs(social_score) >= 60
            and social_bias != bias_4h
        )
        direction = bias_4h if timeframe_aligned and not news_conflicts and not social_conflicts else "WAIT"
        if direction != "WAIT" and self._vote(direction) != (1 if combined_score > 0 else -1):
            direction = "WAIT"

        confidence_score = 48
        if bias_4h in ("LONG", "SHORT") and bias_15m == bias_4h:
            confidence_score += 18
        if bias_3m == bias_4h:
            confidence_score += 8
        if news_available:
            if news_bias == direction:
                confidence_score += round(abs(news_score) * 0.12)
            elif news_conflicts:
                confidence_score -= round(abs(news_score) * 0.15)
        else:
            confidence_score = min(confidence_score, 55)
        if social_available and direction != "WAIT" and social_bias == direction:
            confidence_score += round(abs(social_score) * 0.06)
        elif social_conflicts:
            confidence_score -= round(abs(social_score) * 0.08)
        confidence_score = max(35, min(85, confidence_score))

        if direction == "WAIT":
            classification = "NO TRADE"
        elif not news_available:
            classification = "TECHNICAL ONLY"
        elif confidence_score >= 75:
            classification = "HIGH CONFIDENCE"
        else:
            classification = "MEDIUM CONFIDENCE"

        entry_price = current_price
        if direction == "LONG":
            stop_loss = round(entry_price * 0.985, 2)
            tp1 = round(entry_price * 1.015, 2)
            tp2 = round(entry_price * 1.030, 2)
            tp3 = round(entry_price * 1.050, 2)
        elif direction == "SHORT":
            stop_loss = round(entry_price * 1.015, 2)
            tp1 = round(entry_price * 0.985, 2)
            tp2 = round(entry_price * 0.970, 2)
            tp3 = round(entry_price * 0.950, 2)
        else:
            stop_loss = tp1 = tp2 = tp3 = entry_price

        risk_reward = (
            round(abs(tp2 - entry_price) / abs(entry_price - stop_loss), 2)
            if stop_loss != entry_price else 0.0
        )

        supporting_reasons = [
            f"4H bias: {bias_4h}; 15M bias: {bias_15m}; 3M bias: {bias_3m}.",
        ]
        if news_available:
            analysis_source = (
                "OpenAI contextual analysis"
                if news["analysisMode"] == "openai"
                else "RSS headline keyword fallback"
            )
            supporting_reasons.append(
                f"{analysis_source} rates news sentiment as {news['sentiment'].lower()} "
                f"(score {news_score:+d}/100 across {news['articlesAnalyzed']} headlines)."
            )
        else:
            supporting_reasons.append(
                "Fresh live-news sentiment is unavailable or has fewer than 3 recent headlines; "
                "confidence is capped and no news vote is applied."
            )
        if social_available:
            supporting_reasons.append(
                f"X sentiment is {social['sentiment'].lower()} "
                f"(score {social_score:+d}/100 across {social['tweetsAnalyzed']} recent posts; "
                "keyword estimate, not fact-checked)."
            )
        else:
            supporting_reasons.append(
                f"X sentiment is not used; {social['tweetsAnalyzed']} recent posts are available "
                f"and at least {social['minimumPostsForSignal']} are required."
            )
        if news_conflicts:
            supporting_reasons.append(
                "Strong news sentiment conflicts with the 4H technical direction; the signal is set to WAIT."
            )
        if social_conflicts:
            supporting_reasons.append(
                "Strong X sentiment conflicts with the 4H technical direction; the signal is set to WAIT."
            )
        if not timeframe_aligned:
            supporting_reasons.append(
                "The 4H, 15M, and 3M timeframes are not sufficiently aligned; wait for confirmation."
            )
        elif direction != "WAIT":
            supporting_reasons.append(
                f"Technical timeframes align for a {direction.lower()} bias."
            )

        if direction == "LONG":
            invalidation_conditions = [
                f"Break and close below 4H support at {ta_4h['support']}.",
                "Reassess if 15M or 3M bias turns bearish.",
            ]
        elif direction == "SHORT":
            invalidation_conditions = [
                f"Break and close above 4H resistance at {ta_4h['resistance']}.",
                "Reassess if 15M or 3M bias turns bullish.",
            ]
        else:
            invalidation_conditions = [
                "Wait for 4H and 15M bias to align before considering a trade.",
                "Do not treat this WAIT signal as an entry recommendation.",
            ]

        return {
            "symbol": symbol,
            "direction": direction,
            "classification": classification,
            "confidenceScore": confidence_score,
            "currentPrice": current_price,
            "entryZone": f"{round(entry_price * 0.998, 2)} - {round(entry_price * 1.002, 2)}",
            "stopLoss": stop_loss,
            "takeProfit1": tp1,
            "takeProfit2": tp2,
            "takeProfit3": tp3,
            "riskRewardRatio": risk_reward,
            "maxRiskPercent": 1.0,
            "timeframeAnalysis": {
                "fourHour": ta_4h,
                "fifteenMin": ta_15m,
                "threeMin": ta_3m,
            },
            "newsSentiment": news["sentiment"],
            "newsAnalysis": {
                **news,
                "usedInSignal": news_available,
                "contribution": round(news_score / 100 * 1.25, 2) if news_available else 0,
            },
            "socialSentiment": social["sentiment"],
            "socialAnalysis": {
                **social,
                "usedInSignal": social_available,
                "contribution": round(social_score / 100 * 0.5, 2) if social_available else 0,
            },
            "supportingReasons": supporting_reasons,
            "invalidationConditions": invalidation_conditions,
        }


ai_signal_service = AISignalService()
