import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from app.services.paper_trade_service import PaperTradeService


def timestamp_ms(hour, minute, day=15):
    return int(datetime(2026, 12, day, hour, minute, tzinfo=timezone.utc).timestamp() * 1000)


def candle(hour, minute, low, high, close, day=15):
    return {
        "time": timestamp_ms(hour, minute, day) // 1000,
        "low": low,
        "high": high,
        "close": close
    }


def long_signal():
    return {
        "symbol": "BTCUSDT",
        "direction": "LONG",
        "currentPrice": 100,
        "entryZone": "99.80 - 100.20",
        "stopLoss": 98.5,
        "takeProfit1": 101.5,
        "confidenceScore": 70
    }


def short_signal():
    return {
        "symbol": "BTCUSDT",
        "direction": "SHORT",
        "currentPrice": 100,
        "entryZone": "99.80 - 100.20",
        "stopLoss": 101.5,
        "takeProfit1": 98.5,
        "confidenceScore": 70
    }


class PaperTradeServiceTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.service = PaperTradeService(Path(self.temp_dir.name) / "trades.sqlite3")

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_tp1_closes_win_and_repeated_direction_is_not_duplicated(self):
        opened_at = timestamp_ms(12, 1)
        opening_candle = [candle(12, 0, 99, 101, 100)]
        first_report = self.service.process_cycle(
            long_signal(), opening_candle, True, now_ms=opened_at
        )
        self.service.process_cycle(
            long_signal(), opening_candle, True, now_ms=opened_at + 60_000
        )
        report = self.service.process_cycle(
            {"direction": "WAIT", "symbol": "BTCUSDT"},
            opening_candle + [candle(12, 3, 99, 102, 101.8)],
            True,
            now_ms=timestamp_ms(12, 5)
        )

        self.assertEqual(first_report["summary"]["totalTrades"], 1)
        self.assertEqual(report["summary"]["totalTrades"], 1)
        self.assertEqual(report["summary"]["wins"], 1)
        self.assertEqual(report["trades"][0]["outcome_reason"], "TAKE_PROFIT_1")

    def test_stop_wins_if_stop_and_target_hit_in_same_candle(self):
        self.service.process_cycle(
            long_signal(),
            [candle(12, 0, 99, 101, 100)],
            True,
            now_ms=timestamp_ms(12, 1)
        )
        report = self.service.process_cycle(
            {"direction": "WAIT", "symbol": "BTCUSDT"},
            [candle(12, 0, 99, 101, 100), candle(12, 3, 98, 102, 100)],
            True,
            now_ms=timestamp_ms(12, 5)
        )

        self.assertEqual(report["summary"]["losses"], 1)
        self.assertEqual(report["trades"][0]["outcome_reason"], "STOP_AND_TP1_SAME_CANDLE")

    def test_short_tp1_closes_as_win(self):
        self.service.process_cycle(
            short_signal(),
            [candle(12, 0, 99, 101, 100)],
            True,
            now_ms=timestamp_ms(12, 1)
        )
        report = self.service.process_cycle(
            {"direction": "WAIT", "symbol": "BTCUSDT"},
            [candle(12, 0, 99, 101, 100), candle(12, 3, 98, 101, 99)],
            True,
            now_ms=timestamp_ms(12, 5)
        )

        self.assertEqual(report["summary"]["wins"], 1)
        self.assertEqual(report["trades"][0]["outcome_reason"], "TAKE_PROFIT_1")

    def test_open_trade_is_marked_to_market_at_utc_day_end(self):
        self.service.process_cycle(
            long_signal(),
            [candle(23, 45, 99, 101, 100)],
            True,
            now_ms=timestamp_ms(23, 46)
        )
        candles = [
            candle(23, 45, 99, 101, 100),
            candle(23, 48, 99, 101.2, 100.5),
            candle(23, 51, 99, 101.3, 101.0),
            candle(23, 54, 99, 101.2, 100.8),
            candle(23, 57, 99, 101.2, 101.1)
        ]
        self.service.process_cycle(
            {"direction": "WAIT", "symbol": "BTCUSDT"},
            candles,
            True,
            now_ms=timestamp_ms(0, 1, day=16)
        )
        report = self.service.get_daily_report("2026-12-15")

        self.assertEqual(report["summary"]["wins"], 1)
        self.assertEqual(report["trades"][0]["outcome_reason"], "UTC_DAY_END")
        self.assertEqual(report["trades"][0]["exit_price"], 101.1)

    def test_fallback_data_does_not_create_paper_trades(self):
        report = self.service.process_cycle(
            long_signal(),
            [candle(12, 0, 99, 101, 100)],
            False,
            now_ms=timestamp_ms(12, 1)
        )

        self.assertEqual(report["summary"]["totalTrades"], 0)

    def test_paper_trade_persists_after_service_recreation(self):
        self.service.process_cycle(
            long_signal(),
            [candle(12, 0, 99, 101, 100)],
            True,
            now_ms=timestamp_ms(12, 1)
        )
        restarted_service = PaperTradeService(self.service.db_path)

        report = restarted_service.get_daily_report("2026-12-15")

        self.assertEqual(report["summary"]["totalTrades"], 1)
        self.assertEqual(report["trades"][0]["status"], "OPEN")

    def test_trade_events_are_emitted_once_after_saved_changes(self):
        events = []
        self.service.process_cycle(
            long_signal(),
            [candle(12, 0, 99, 101, 100)],
            True,
            now_ms=timestamp_ms(12, 1),
            on_event=events.append
        )
        self.service.process_cycle(
            {"direction": "WAIT", "symbol": "BTCUSDT"},
            [candle(12, 0, 99, 101, 100), candle(12, 3, 99, 102, 101.8)],
            True,
            now_ms=timestamp_ms(12, 5),
            on_event=events.append
        )

        self.assertEqual([event["type"] for event in events], [
            "paper_trade_opened",
            "paper_trade_closed"
        ])


if __name__ == "__main__":
    unittest.main()
