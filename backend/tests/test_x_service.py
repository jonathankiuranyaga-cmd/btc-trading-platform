import unittest
from unittest.mock import patch

import requests

from app.services.x_service import XService


class FakeXResponse:
    def __init__(self, body):
        self.body = body

    def raise_for_status(self):
        return None

    def json(self):
        return self.body


class XServiceTests(unittest.TestCase):
    def test_unconfigured_service_does_not_make_a_request(self):
        service = XService("")
        with patch("app.services.x_service.requests.get") as get:
            analysis = service.get_analysis()

        self.assertEqual(analysis["status"], "unavailable")
        self.assertFalse(analysis["usedInSignal"])
        get.assert_not_called()

    def test_configured_service_fetches_posts_and_scores_sentiment(self):
        service = XService("private-token")
        response = FakeXResponse({
            "data": [
                {
                    "id": "123",
                    "text": "Bitcoin breakout looks bullish",
                    "author_id": "user-1",
                    "created_at": "2026-12-16T10:00:00Z",
                }
            ],
            "includes": {
                "users": [{"id": "user-1", "name": "Trader", "username": "trader"}]
            },
        })
        with patch("app.services.x_service.requests.get", return_value=response) as get:
            tweets = service.get_tweets()
            analysis = service.get_analysis()

        self.assertEqual(len(tweets), 1)
        self.assertEqual(tweets[0]["sentiment"], "BULLISH")
        self.assertEqual(tweets[0]["url"], "https://x.com/trader/status/123")
        self.assertEqual(analysis["sentiment"], "BULLISH")
        self.assertFalse(analysis["usedInSignal"])
        get.assert_called_once()
        self.assertEqual(get.call_args.kwargs["headers"]["Authorization"], "Bearer private-token")

    def test_signal_sentiment_requires_at_least_ten_recent_posts(self):
        service = XService("private-token")
        posts = [
            {"id": str(index), "text": "Bitcoin breakout bullish", "author_id": "user-1"}
            for index in range(10)
        ]
        response = FakeXResponse({
            "data": posts,
            "includes": {
                "users": [{"id": "user-1", "name": "Trader", "username": "trader"}]
            },
        })
        with patch("app.services.x_service.requests.get", return_value=response):
            analysis = service.get_analysis()

        self.assertEqual(analysis["tweetsAnalyzed"], 10)
        self.assertTrue(analysis["usedInSignal"])

    def test_request_failure_is_reported_without_disclosing_token(self):
        token = "private-token"
        service = XService(token)
        with patch(
            "app.services.x_service.requests.get",
            side_effect=requests.Timeout("request URL contained private-token"),
        ):
            analysis = service.get_analysis()

        self.assertEqual(analysis["status"], "error")
        self.assertIn("X recent search failed", analysis["lastError"])
        self.assertNotIn(token, analysis["lastError"])


if __name__ == "__main__":
    unittest.main()
