import unittest
from unittest.mock import patch

import requests

from app.services.binance_service import BinanceService


class BinanceFallbackTests(unittest.TestCase):
    def setUp(self):
        self.service = BinanceService()

    @patch("app.services.binance_service.requests.get", side_effect=requests.Timeout("offline"))
    def test_ticker_fallback_uses_selected_pair_price(self, _get):
        ticker = self.service.get_ticker("SOLUSDT")

        self.assertEqual(ticker["symbol"], "SOLUSDT")
        self.assertEqual(ticker["price"], self.service.FALLBACK_PRICES["SOLUSDT"])

    @patch("app.services.binance_service.requests.get", side_effect=requests.Timeout("offline"))
    def test_candle_fallback_stays_near_selected_pair_price(self, _get):
        candles = self.service.get_klines("ETHUSDT", "4h", 10)
        prices = [candle[price] for candle in candles for price in ("open", "high", "low", "close")]
        base_price = self.service.FALLBACK_PRICES["ETHUSDT"]

        self.assertEqual(len(candles), 10)
        self.assertTrue(all(0 < price < base_price * 1.1 for price in prices))
