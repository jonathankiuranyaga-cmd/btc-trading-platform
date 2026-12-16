import unittest
from unittest.mock import patch

import requests

from app.services.telegram_service import TelegramService


class FakeTelegramResponse:
    status_code = 200

    @staticmethod
    def json():
        return {"ok": True}


class TelegramServiceTests(unittest.TestCase):
    def test_unconfigured_service_does_not_make_a_request(self):
        service = TelegramService("", "")
        with patch("app.services.telegram_service.requests.post") as post:
            success, message = service.send_message("test")

        self.assertFalse(success)
        self.assertIn("TELEGRAM_BOT_TOKEN", message)
        post.assert_not_called()

    def test_configured_service_sends_using_server_side_credentials(self):
        service = TelegramService("private-token", "chat-123")
        with patch(
            "app.services.telegram_service.requests.post",
            return_value=FakeTelegramResponse()
        ) as post:
            success, message = service.send_message("paper signal")

        self.assertTrue(success)
        self.assertEqual(message, "Alert sent.")
        self.assertIn("private-token", post.call_args.args[0])
        self.assertEqual(post.call_args.kwargs["json"]["chat_id"], "chat-123")

    def test_network_failure_message_does_not_disclose_the_token(self):
        token = "private-token"
        service = TelegramService(token, "chat-123")
        with patch(
            "app.services.telegram_service.requests.post",
            side_effect=requests.Timeout("request URL contained token")
        ):
            success, message = service.send_message("paper signal")

        self.assertFalse(success)
        self.assertNotIn(token, message)
        self.assertIn("Timeout", message)

    def test_test_message_is_rate_limited(self):
        service = TelegramService("private-token", "chat-123")
        with patch(
            "app.services.telegram_service.requests.post",
            return_value=FakeTelegramResponse()
        ) as post:
            first_success, _ = service.send_test_message()
            second_success, second_message = service.send_test_message()

        self.assertTrue(first_success)
        self.assertFalse(second_success)
        self.assertIn("wait one minute", second_message)
        post.assert_called_once()

    def test_example_placeholders_are_not_reported_as_configured(self):
        service = TelegramService("your_telegram_bot_token_here", "your_telegram_chat_id_here")
        status = service.get_status()

        self.assertFalse(status["configured"])
        self.assertNotIn("bot_token", status)


if __name__ == "__main__":
    unittest.main()
