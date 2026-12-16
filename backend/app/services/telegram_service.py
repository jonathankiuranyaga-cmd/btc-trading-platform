import logging
import threading
import time

import requests

from app.config import TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID


logger = logging.getLogger(__name__)


class TelegramService:
    def __init__(self, bot_token=None, chat_id=None):
        self.bot_token = (bot_token if bot_token is not None else TELEGRAM_BOT_TOKEN).strip()
        self.chat_id = (chat_id if chat_id is not None else TELEGRAM_CHAT_ID).strip()
        self._test_send_lock = threading.Lock()
        self._last_test_send = 0

    def get_status(self):
        placeholders = ("your_", "<", "replace")
        configured = (
            bool(self.bot_token and self.chat_id)
            and not self.bot_token.lower().startswith(placeholders)
            and not self.chat_id.lower().startswith(placeholders)
        )
        return {
            "configured": configured,
            "alerts": ["paper_trade_opened", "paper_trade_closed"]
        }

    def send_message(self, text):
        if not self.get_status()["configured"]:
            return False, "Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the backend environment."

        url = f"https://api.telegram.org/bot{self.bot_token}/sendMessage"
        try:
            response = requests.post(
                url,
                json={"chat_id": self.chat_id, "text": text},
                timeout=10
            )
        except requests.RequestException as error:
            logger.warning("Telegram request failed (%s)", type(error).__name__)
            return False, f"Telegram connection failed ({type(error).__name__})."

        if response.status_code != 200:
            logger.warning("Telegram API returned HTTP %s", response.status_code)
            return False, f"Telegram API returned HTTP {response.status_code}."

        try:
            result = response.json()
        except ValueError:
            logger.warning("Telegram API returned an invalid response body")
            return False, "Telegram returned an invalid response."

        if not isinstance(result, dict) or result.get("ok") is not True:
            logger.warning("Telegram API rejected a message")
            return False, "Telegram rejected the message; verify the bot and chat configuration."
        return True, "Test message sent." if text.startswith("BTC Intelligence Telegram test") else "Alert sent."

    def send_test_message(self):
        if not self.get_status()["configured"]:
            return False, "Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the backend environment."

        with self._test_send_lock:
            now = time.monotonic()
            if now - self._last_test_send < 60:
                return False, "A test message was sent recently. Please wait one minute before trying again."
            self._last_test_send = now

        return self.send_message(
            "BTC Intelligence Telegram test. Paper-trade alerts are connected; this message does not place an order."
        )

    @staticmethod
    def format_trade_event(event):
        trade = event["trade"]
        direction = trade["direction"]
        symbol = trade["symbol"]

        if event["type"] == "paper_trade_opened":
            return "\n".join((
                f"BTC Intelligence paper {direction} signal: {symbol}",
                f"Entry zone: ${trade['entry_zone_low']:,.2f} – ${trade['entry_zone_high']:,.2f}",
                f"Paper entry: ${trade['entry_price']:,.2f}",
                f"Stop: ${trade['stop_loss']:,.2f} | TP1: ${trade['take_profit1']:,.2f}",
                f"Signal confidence: {trade['confidence_score']}%",
                "Simulation only; no exchange order was placed."
            ))

        reason = {
            "TAKE_PROFIT_1": "TP1 reached",
            "STOP_LOSS": "Stop-loss reached",
            "STOP_AND_TP1_SAME_CANDLE": "Stop and TP1 touched in one candle; conservatively scored as a loss",
            "UTC_DAY_END": "Closed at UTC day-end mark"
        }.get(trade["outcome_reason"], trade["outcome_reason"])
        pnl = trade["return_percent"]
        return "\n".join((
            f"BTC Intelligence paper trade closed: {symbol} {direction}",
            f"Result: {trade['status']} — {reason}",
            f"Entry: ${trade['entry_price']:,.2f} | Exit: ${trade['exit_price']:,.2f}",
            f"Gross price move: {pnl:+.4f}%",
            "Simulation only; no exchange order was placed."
        ))

    def notify_trade_event(self, event):
        text = self.format_trade_event(event)
        success, message = self.send_message(text)
        if not success and self.get_status()["configured"]:
            logger.warning("Paper trade Telegram notification was not delivered: %s", message)
        return success, message


telegram_service = TelegramService()
