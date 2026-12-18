import time
import threading
import requests
import pandas as pd
import numpy as np
from app.config import BINANCE_API_URL

class BinanceService:
    FALLBACK_PRICES = {
        "BTCUSDT": 91250.0,
        "ETHUSDT": 3400.0,
        "SOLUSDT": 150.0,
        "BNBUSDT": 600.0,
    }

    def __init__(self):
        self.base_url = BINANCE_API_URL
        self._status_lock = threading.Lock()
        self._feed_status = {}

    def _candidate_urls(self):
        candidates = [self.base_url, "https://api.binance.us", "https://api.binance.com"]
        return list(dict.fromkeys(url.rstrip("/") for url in candidates if url))

    def _record_feed_status(self, feed_key, source, error=None):
        now = int(time.time() * 1000)
        with self._status_lock:
            previous = self._feed_status.get(feed_key, {})
            self._feed_status[feed_key] = {
                "source": source,
                "lastAttemptAt": now,
                "lastSuccessAt": now if source == "binance" else previous.get("lastSuccessAt"),
                "lastError": error
            }

    @staticmethod
    def _describe_feed_status(feed_status, now):
        if feed_status is None:
            return {
                "status": "unknown",
                "source": "No data request recorded",
                "lastAttemptAt": None,
                "lastSuccessAt": None,
                "lastError": None
            }

        source = feed_status["source"]
        age_ms = now - feed_status["lastAttemptAt"]
        status = "fallback" if source == "fallback" else ("stale" if age_ms > 5 * 60 * 1000 else "live")
        return {
            "status": status,
            "source": "Binance Spot API" if source == "binance" else "Generated fallback data",
            "lastAttemptAt": feed_status["lastAttemptAt"],
            "lastSuccessAt": feed_status["lastSuccessAt"],
            "lastError": feed_status["lastError"]
        }

    def get_market_data_status(self, symbol: str = "BTCUSDT"):
        now = int(time.time() * 1000)
        with self._status_lock:
            ticker_status = self._feed_status.get(("ticker", symbol))
            candle_statuses = {
                interval: self._feed_status.get(("klines", symbol, interval))
                for interval in ("4h", "15m", "3m")
            }

        return {
            "symbol": symbol,
            "checkedAt": now,
            "ticker": self._describe_feed_status(ticker_status, now),
            "candles": {
                interval: self._describe_feed_status(feed_status, now)
                for interval, feed_status in candle_statuses.items()
            }
        }

    def get_ticker(self, symbol: str = "BTCUSDT"):
        error_message = "No valid response received from Binance"
        for base_url in self._candidate_urls():
            try:
                url = f"{base_url}/api/v3/ticker/24hr"
                params = {"symbol": symbol}
                response = requests.get(url, params=params, timeout=5)
                if response.status_code == 200:
                    data = response.json()
                    price = float(data.get("lastPrice", 0))
                    if price <= 0:
                        raise ValueError("Binance returned an invalid ticker price")
                    self._record_feed_status(("ticker", symbol), "binance")
                    return {
                        "symbol": symbol,
                        "price": price,
                        "priceChangePercent": float(data.get("priceChangePercent", 0)),
                        "highPrice": float(data.get("highPrice", 0)),
                        "lowPrice": float(data.get("lowPrice", 0)),
                        "volume": float(data.get("volume", 0)),
                        "quoteVolume": float(data.get("quoteVolume", 0)),
                        "timestamp": int(time.time() * 1000)
                    }
                error_message = f"Binance HTTP {response.status_code}"
            except (requests.RequestException, ValueError, TypeError) as error:
                error_message = f"{type(error).__name__}: {error}"[:200]
                print(f"Error fetching ticker from Binance: {error}")
        
        # Fallback realistic mock data if offline
        self._record_feed_status(("ticker", symbol), "fallback", error_message)
        fallback_price = self.FALLBACK_PRICES.get(symbol, 100.0)
        return {
            "symbol": symbol,
            "price": fallback_price,
            "priceChangePercent": 2.45,
            "highPrice": round(fallback_price * 1.0093, 2),
            "lowPrice": round(fallback_price * 0.9797, 2),
            "volume": 45120.50,
            "quoteVolume": fallback_price * 45120.50,
            "timestamp": int(time.time() * 1000)
        }

    def get_klines(self, symbol: str = "BTCUSDT", interval: str = "4h", limit: int = 100):
        error_message = "No valid response received from Binance"
        for base_url in self._candidate_urls():
            try:
                url = f"{base_url}/api/v3/klines"
                params = {"symbol": symbol, "interval": interval, "limit": limit}
                response = requests.get(url, params=params, timeout=5)
                if response.status_code == 200:
                    raw_data = response.json()
                    if not raw_data:
                        raise ValueError("Binance returned no candles")
                    candles = []
                    for k in raw_data:
                        candles.append({
                            "time": int(k[0] / 1000),
                            "open": float(k[1]),
                            "high": float(k[2]),
                            "low": float(k[3]),
                            "close": float(k[4]),
                            "volume": float(k[5])
                        })
                    self._record_feed_status(("klines", symbol, interval), "binance")
                    return candles
                error_message = f"Binance HTTP {response.status_code}"
            except (requests.RequestException, ValueError, TypeError, IndexError) as error:
                error_message = f"{type(error).__name__}: {error}"[:200]
                print(f"Error fetching klines from Binance: {error}")

        # Fallback mock candles
        self._record_feed_status(("klines", symbol, interval), "fallback", error_message)
        now = int(time.time())
        interval_secs = 14400 if interval == "4h" else (900 if interval == "15m" else 180)
        base_price = self.FALLBACK_PRICES.get(symbol, 100.0)
        price_scale = base_price / self.FALLBACK_PRICES["BTCUSDT"]
        candles = []
        for i in range(limit):
            t = now - (limit - i) * interval_secs
            op = base_price + np.sin(i * 0.2) * 500 * price_scale
            cl = op + np.cos(i * 0.3) * 300 * price_scale
            hi = max(op, cl) + abs(np.sin(i)) * 150 * price_scale
            lo = min(op, cl) - abs(np.cos(i)) * 150 * price_scale
            candles.append({
                "time": t,
                "open": round(op, 2),
                "high": round(hi, 2),
                "low": round(lo, 2),
                "close": round(cl, 2),
                "volume": round(100 + np.random.uniform(10, 50), 2)
            })
            base_price = cl
        return candles

    def get_order_book(self, symbol: str = "BTCUSDT", limit: int = 10):
        try:
            url = f"{self.base_url}/api/v3/depth"
            params = {"symbol": symbol, "limit": limit}
            response = requests.get(url, params=params, timeout=5)
            if response.status_code == 200:
                data = response.json()
                bids = [[float(p), float(q)] for p, q in data.get("bids", [])]
                asks = [[float(p), float(q)] for p, q in data.get("asks", [])]
                return {"bids": bids, "asks": asks, "timestamp": int(time.time() * 1000)}
        except Exception as e:
            print(f"Error fetching order book: {e}")
        
        return {
            "bids": [[91240.0, 1.2], [91230.0, 2.5], [91200.0, 5.0]],
            "asks": [[91260.0, 0.8], [91270.0, 3.1], [91300.0, 4.2]],
            "timestamp": int(time.time() * 1000)
        }

binance_service = BinanceService()
