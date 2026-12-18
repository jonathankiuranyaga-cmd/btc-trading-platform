from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import time
import logging
import threading
import requests
from datetime import date, datetime, timezone
from pathlib import Path
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import DEFAULT_SYMBOL, OPENAI_API_KEY, OPENAI_CHAT_MODEL
from app.services.binance_service import binance_service
from app.services.ta_service import ta_service
from app.services.news_service import news_service
from app.services.x_service import x_service
from app.services.ai_signal_service import ai_signal_service
from app.services.paper_trade_service import paper_trade_service
from app.services.telegram_service import telegram_service
from app.routers.backtest import router as backtest_router


app = FastAPI(title="AI-Powered Bitcoin Trading Intelligence Platform", version="1.0.0")
logger = logging.getLogger(__name__)
_paper_trade_tracker_stop = threading.Event()
_paper_trade_tracker_thread = None

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(backtest_router)

def _paper_trade_tracker_loop():
    while not _paper_trade_tracker_stop.is_set():
        try:
            signal = ai_signal_service.generate_signal(DEFAULT_SYMBOL)
            candles = binance_service.get_klines(DEFAULT_SYMBOL, "3m", 500)
            feed_status = binance_service.get_market_data_status(DEFAULT_SYMBOL)
            feeds = [feed_status["ticker"], *feed_status["candles"].values()]
            data_is_live = bool(candles) and all(feed["status"] == "live" for feed in feeds)
            paper_trade_service.process_cycle(
                signal,
                candles,
                data_is_live,
                on_event=telegram_service.notify_trade_event
            )
        except Exception:
            logger.exception("Paper trade tracker cycle failed")
        if _paper_trade_tracker_stop.wait(180):
            break


@app.on_event("startup")
def start_paper_trade_tracker():
    global _paper_trade_tracker_thread
    if _paper_trade_tracker_thread is None or not _paper_trade_tracker_thread.is_alive():
        _paper_trade_tracker_stop.clear()
        _paper_trade_tracker_thread = threading.Thread(
            target=_paper_trade_tracker_loop,
            name="paper-trade-tracker",
            daemon=True
        )
        _paper_trade_tracker_thread.start()


@app.on_event("shutdown")
def stop_paper_trade_tracker():
    _paper_trade_tracker_stop.set()
    if _paper_trade_tracker_thread is not None:
        _paper_trade_tracker_thread.join(timeout=5)


@app.get("/")
def read_root():
    frontend_index = Path(__file__).resolve().parents[2] / "frontend" / "dist" / "index.html"
    if frontend_index.is_file():
        return FileResponse(frontend_index)
    return {
        "status": "online",
        "platform": "AI-Powered Bitcoin Trading Intelligence Platform",
        "version": "1.0.0",
        "defaultPair": "BTCUSDT"
    }

@app.get("/api/market/ticker")
def get_ticker(symbol: str = "BTCUSDT"):
    return binance_service.get_ticker(symbol)

@app.get("/api/market/status")
def get_market_data_status(symbol: str = "BTCUSDT"):
    return binance_service.get_market_data_status(symbol)

@app.get("/api/market/klines")
def get_klines(symbol: str = "BTCUSDT", interval: str = "4h", limit: int = 100):
    return binance_service.get_klines(symbol, interval, limit)

@app.get("/api/market/orderbook")
def get_order_book(symbol: str = "BTCUSDT", limit: int = 10):
    return binance_service.get_order_book(symbol, limit)

@app.get("/api/analysis/multitimeframe")
def get_multitimeframe_analysis(symbol: str = "BTCUSDT"):
    c4h = binance_service.get_klines(symbol, "4h", 100)
    c15m = binance_service.get_klines(symbol, "15m", 100)
    c3m = binance_service.get_klines(symbol, "3m", 100)
    
    return {
        "symbol": symbol,
        "timestamp": int(time.time() * 1000),
        "fourHour": ta_service.analyze_market_structure(c4h),
        "fifteenMin": ta_service.analyze_market_structure(c15m),
        "threeMin": ta_service.analyze_market_structure(c3m)
    }

@app.get("/api/news")
def get_news():
    return news_service.get_news()

@app.get("/api/news/analysis")
def get_news_analysis():
    return news_service.get_analysis()

@app.get("/api/tweets")
def get_tweets():
    return x_service.get_tweets()

@app.get("/api/social/analysis")
def get_social_analysis():
    return x_service.get_analysis()

@app.get("/api/signals/latest")
def get_latest_signal(symbol: str = "BTCUSDT"):
    try:
        return ai_signal_service.generate_signal(symbol)
    except Exception as error:
        logger.exception("Failed to generate %s signal", symbol)
        ticker = binance_service.get_ticker(symbol)
        current_price = ticker["price"]
        neutral_analysis = {
            "trend": "SIDEWAYS",
            "bias": "NEUTRAL",
            "current_price": current_price,
            "support": round(current_price * 0.98, 2),
            "resistance": round(current_price * 1.02, 2),
            "bos": False,
            "choch": False,
            "fvg": [],
            "order_blocks": []
        }
        return {
            "symbol": symbol,
            "direction": "WAIT",
            "classification": "NO TRADE",
            "confidenceScore": 35,
            "currentPrice": current_price,
            "entryZone": f"{round(current_price * 0.998, 2)} - {round(current_price * 1.002, 2)}",
            "stopLoss": current_price,
            "takeProfit1": current_price,
            "takeProfit2": current_price,
            "takeProfit3": current_price,
            "riskRewardRatio": 0.0,
            "maxRiskPercent": 1.0,
            "timeframeAnalysis": {
                "fourHour": neutral_analysis,
                "fifteenMin": neutral_analysis,
                "threeMin": neutral_analysis,
            },
            "newsSentiment": "UNAVAILABLE",
            "newsAnalysis": {
                "status": "unavailable",
                "sentiment": "UNAVAILABLE",
                "score": 0,
                "articlesAnalyzed": 0,
                "sources": [],
                "usedInSignal": False,
                "contribution": 0,
            },
            "socialSentiment": "UNAVAILABLE",
            "socialAnalysis": {
                "status": "unavailable",
                "sentiment": "UNAVAILABLE",
                "score": 0,
                "tweetsAnalyzed": 0,
                "minimumPostsForSignal": 10,
                "usedInSignal": False,
                "contribution": 0,
            },
            "supportingReasons": [
                "Live signal generation is temporarily unavailable.",
                "Wait for market data and technical timeframes to recover.",
            ],
            "invalidationConditions": [
                "Do not treat this fallback as an entry recommendation.",
            ],
        }

@app.get("/api/trades/daily")
def get_daily_paper_trades(day: Optional[str] = None):
    if day is None:
        day = datetime.now(timezone.utc).date().isoformat()
    else:
        try:
            parsed_day = date.fromisoformat(day)
            if parsed_day.isoformat() != day:
                raise ValueError("Day must use YYYY-MM-DD format.")
            day = parsed_day.isoformat()
        except ValueError as error:
            raise HTTPException(status_code=400, detail="Day must use YYYY-MM-DD format.") from error
    return paper_trade_service.get_daily_report(day)

@app.get("/api/telegram/status")
def get_telegram_status():
    return telegram_service.get_status()

@app.post("/api/telegram/test")
def send_telegram_test():
    if not telegram_service.get_status()["configured"]:
        raise HTTPException(
            status_code=503,
            detail="Configure TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the backend environment."
        )
    success, message = telegram_service.send_test_message()
    if not success:
        raise HTTPException(status_code=502, detail=message)
    return {"status": "sent", "message": message}

class RiskCalcRequest(BaseModel):
    accountEquity: float
    riskPercent: float
    entryPrice: float
    stopLoss: float
    leverage: int = 1

@app.post("/api/risk/calculate")
def calculate_risk(req: RiskCalcRequest):
    risk_amount = req.accountEquity * (req.riskPercent / 100.0)
    price_diff = abs(req.entryPrice - req.stopLoss)
    if price_diff == 0:
        raise HTTPException(status_code=400, detail="Stop loss cannot equal entry price.")
    
    position_size_btc = risk_amount / price_diff
    position_value = position_size_btc * req.entryPrice
    margin_required = position_value / req.leverage

    return {
        "accountEquity": req.accountEquity,
        "riskPercent": req.riskPercent,
        "riskAmountUSD": round(risk_amount, 2),
        "positionSizeBTC": round(position_size_btc, 4),
        "positionValueUSD": round(position_value, 2),
        "marginRequiredUSD": round(margin_required, 2),
        "leverage": req.leverage
    }

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    symbol: Optional[str] = "BTCUSDT"

@app.post("/api/ai/chat")
def ai_chat(req: ChatRequest):
    symbol = req.symbol or "BTCUSDT"
    msg = req.message
    msg_lower = msg.lower()
    
    ticker = binance_service.get_ticker(symbol)
    signal = ai_signal_service.generate_signal(symbol)

    if OPENAI_API_KEY:
        four_hour = signal["timeframeAnalysis"]["fourHour"]
        fifteen_min = signal["timeframeAnalysis"]["fifteenMin"]
        three_min = signal["timeframeAnalysis"]["threeMin"]
        market_status = binance_service.get_market_data_status(symbol)
        system_prompt = (
            "You are a crypto market analysis assistant. Answer clearly using only the supplied context "
            "and the user's question. Distinguish observed data from inference, never invent news, order-book, "
            "on-chain, or whale activity, and do not present analysis as guaranteed financial advice. "
            f"Current pair: {symbol}. "
            f"Ticker price: ${ticker['price']:,.2f}; 24h change: {ticker['priceChangePercent']}%. "
            f"Ticker feed status: {market_status['ticker']['status']}. "
            f"4H structure: trend={four_hour['trend']}, bias={four_hour['bias']}, "
            f"support={four_hour['support']}, resistance={four_hour['resistance']}. "
            f"15M structure: trend={fifteen_min['trend']}, bias={fifteen_min['bias']}. "
            f"3M structure: trend={three_min['trend']}, bias={three_min['bias']}. "
            f"Signal: direction={signal['direction']}, classification={signal['classification']}, "
            f"confidence={signal['confidenceScore']}%, entry zone={signal['entryZone']}, "
            f"stop={signal['stopLoss']}, targets={signal['takeProfit1']}/{signal['takeProfit2']}/{signal['takeProfit3']}. "
            f"News sentiment={signal['newsSentiment']}; news status={signal['newsAnalysis']['status']}. "
            f"X sentiment={signal['socialSentiment']}; X status={signal['socialAnalysis']['status']}."
        )
        try:
            response = requests.post(
                "https://api.openai.com/v1/responses",
                headers={
                    "Authorization": f"Bearer {OPENAI_API_KEY}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": OPENAI_CHAT_MODEL,
                    "store": False,
                    "input": [
                        {"role": "developer", "content": system_prompt},
                        {"role": "user", "content": msg}
                    ],
                    "max_output_tokens": 500
                },
                timeout=20
            )
        except requests.Timeout as error:
            logger.warning("OpenAI chat request timed out for %s", symbol)
            raise HTTPException(status_code=504, detail="AI assistant request timed out.") from error
        except requests.RequestException as error:
            logger.exception("OpenAI chat request failed for %s", symbol)
            raise HTTPException(status_code=502, detail="AI assistant service is unavailable.") from error

        if not response.ok:
            logger.warning("OpenAI chat returned HTTP %s for %s", response.status_code, symbol)
            raise HTTPException(status_code=502, detail="AI assistant service returned an error.")
        try:
            body = response.json()
        except ValueError as error:
            logger.exception("OpenAI chat returned invalid JSON for %s", symbol)
            raise HTTPException(status_code=502, detail="AI assistant returned an invalid response.") from error

        if not isinstance(body, dict):
            logger.warning("OpenAI chat returned an invalid payload for %s", symbol)
            raise HTTPException(status_code=502, detail="AI assistant returned an invalid response.")
        output_text = next(
            (
                content.get("text")
                for item in body.get("output", [])
                if isinstance(item, dict) and item.get("type") == "message"
                for content in item.get("content", [])
                if isinstance(content, dict) and content.get("type") == "output_text"
                and isinstance(content.get("text"), str)
                and content["text"].strip()
            ),
            None
        )
        if not output_text:
            logger.warning("OpenAI chat response contained no text for %s", symbol)
            raise HTTPException(status_code=502, detail="AI assistant returned an empty response.")
        return {
            "userMessage": msg,
            "response": output_text.strip(),
            "provider": "openai",
            "timestamp": int(time.time() * 1000)
        }

    # Fallback rule-based response
    response_text = f"Based on live market data, {symbol} is currently trading at ${ticker['price']:,.2f} with a 24h change of {ticker['priceChangePercent']}%."
    if "doing" in msg_lower or "now" in msg_lower:
        response_text = f"{symbol} is trading at ${ticker['price']:,.2f}. The 4H market structure is {signal['timeframeAnalysis']['fourHour']['trend']}."
    elif "trend" in msg_lower or "4h" in msg_lower:
        response_text = f"The 4H timeframe dominant trend for {symbol} is {signal['timeframeAnalysis']['fourHour']['trend']}. Support is established at ${signal['timeframeAnalysis']['fourHour']['support']:,.2f} and resistance at ${signal['timeframeAnalysis']['fourHour']['resistance']:,.2f}."
    elif "bullish" in msg_lower or "bearish" in msg_lower:
        response_text = f"The AI bias for {symbol} is {signal['direction']} with a confidence score of {signal['confidenceScore']}%. {signal['supportingReasons'][0]}"
    elif "whale" in msg_lower or "order" in msg_lower:
        response_text = f"I do not have validated on-chain or whale-flow data. The current signal is {signal['direction']} ({signal['classification']}); use the chart and order-book feed to assess liquidity."
    elif "15m" in msg_lower or "setup" in msg_lower:
        response_text = f"The 15M trading setup for {symbol} indicates a {signal['timeframeAnalysis']['fifteenMin']['trend']} structure. Traders should wait for a pullback to support or confirmation before entry."
    elif "3m" in msg_lower or "entry" in msg_lower:
        response_text = f"On the 3M timeframe for {symbol}, look for micro BOS, rejection candles, and volume confirmation within entry zone: {signal['entryZone']}."
    elif "news" in msg_lower:
        response_text = f"Available news sentiment for {symbol} is {signal['newsSentiment']}. I do not have enough evidence here to attribute a specific market move to a headline."
    elif "avoid" in msg_lower or "risk" in msg_lower:
        response_text = f"You should avoid trades if price breaks invalidation conditions: {signal['invalidationConditions'][0]}. Always adhere to 1% risk management."
    else:
        response_text = f"Rule-based assistant for {symbol} (OpenAI is not configured). Price: ${ticker['price']:,.2f}; signal: {signal['direction']} ({signal['classification']}). Ask about the 4H trend, current signal, or risk levels."

    return {
        "userMessage": req.message,
        "response": response_text,
        "provider": "local_fallback",
        "timestamp": int(time.time() * 1000)
    }


frontend_dir = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if frontend_dir.is_dir():
    assets_dir = frontend_dir / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_frontend(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")

        requested_file = frontend_dir / full_path
        if full_path and requested_file.is_file():
            return FileResponse(requested_file)
        return FileResponse(frontend_dir / "index.html")
