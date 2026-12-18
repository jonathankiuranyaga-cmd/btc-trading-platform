import unittest
from unittest.mock import Mock, patch

from fastapi import HTTPException

from app import main


class AIChatTests(unittest.TestCase):
    @patch("app.main.OPENAI_API_KEY", "test-key")
    @patch("app.main.binance_service.get_ticker")
    @patch("app.main.ai_signal_service.generate_signal")
    @patch("app.main.binance_service.get_market_data_status")
    @patch("app.main.requests.post")
    def test_openai_error_is_reported_instead_of_falling_back(
        self, post, market_status, generate_signal, get_ticker
    ):
        get_ticker.return_value = {"price": 100.0, "priceChangePercent": 1.0}
        generate_signal.return_value = {
            "timeframeAnalysis": {
                "fourHour": {"trend": "UP", "bias": "LONG", "support": 90, "resistance": 110},
                "fifteenMin": {"trend": "UP", "bias": "LONG"},
                "threeMin": {"trend": "UP", "bias": "LONG"},
            },
            "direction": "LONG",
            "classification": "TECHNICAL ONLY",
            "confidenceScore": 60,
            "entryZone": "99 - 101",
            "stopLoss": 95,
            "takeProfit1": 105,
            "takeProfit2": 110,
            "takeProfit3": 115,
            "newsSentiment": "NEUTRAL",
            "newsAnalysis": {"status": "unavailable"},
            "socialSentiment": "NEUTRAL",
            "socialAnalysis": {"status": "unavailable"},
        }
        market_status.return_value = {"ticker": {"status": "live"}}
        post.return_value = Mock(ok=False, status_code=500)

        with self.assertRaises(HTTPException) as error:
            main.ai_chat(main.ChatRequest(message="What is the trend?", symbol="ETHUSDT"))

        self.assertEqual(error.exception.status_code, 502)
        post.assert_called_once()
        generate_signal.assert_called_once_with("ETHUSDT")
