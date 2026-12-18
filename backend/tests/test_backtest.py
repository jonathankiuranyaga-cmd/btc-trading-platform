import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.routers import backtest


class BacktestTests(unittest.TestCase):
    def test_ambiguous_long_candle_uses_stop_loss(self):
        exit_price, reason = backtest._resolve_exit(
            "LONG",
            100,
            {"open": 100, "high": 103, "low": 98, "close": 101}
        )

        self.assertEqual(exit_price, 99)
        self.assertEqual(reason, "STOP_LOSS_AMBIGUOUS")

    def test_short_return_includes_entry_and_exit_costs(self):
        gross_return, net_return = backtest._returns_after_costs("SHORT", 100, 98)

        self.assertEqual(gross_return, 2.0)
        self.assertLess(net_return, gross_return)

    def test_empty_backtest_reports_no_trades_instead_of_a_fake_win(self):
        metrics = backtest._metrics([])

        self.assertEqual(metrics["totalTrades"], 0)
        self.assertEqual(metrics["winningTrades"], 0)
        self.assertIsNone(metrics["winRatePercentage"])
        self.assertIsNone(metrics["profitFactor"])

    def test_drawdown_uses_compounded_equity(self):
        trades = [
            {"netReturnPercentage": 10},
            {"netReturnPercentage": -10}
        ]

        metrics = backtest._metrics(trades)

        self.assertAlmostEqual(metrics["maxDrawdownPercentage"], 10.0, places=2)
        self.assertAlmostEqual(metrics["netReturnPercentage"], -1.0, places=2)

    @patch.object(backtest.binance_service, "get_market_data_status", return_value={
        "candles": {"4h": {"status": "fallback", "source": "Generated fallback data"}}
    })
    @patch.object(backtest.binance_service, "get_klines", return_value=[])
    def test_backtest_rejects_fallback_candles(self, _get_klines, _get_status):
        with self.assertRaises(HTTPException) as raised:
            backtest.run_backtest()

        self.assertEqual(raised.exception.status_code, 503)

    @patch.object(backtest.ta_service, "calculate_rsi", return_value=[50] * 120)
    @patch.object(backtest.ta_service, "calculate_ema", return_value=[99] * 120)
    @patch.object(backtest.binance_service, "get_market_data_status", return_value={
        "candles": {"4h": {"status": "live", "source": "Binance Spot API"}}
    })
    @patch.object(backtest.binance_service, "get_klines")
    def test_live_candles_produce_separate_out_of_sample_results(
        self, get_klines, _get_status, _calculate_ema, _calculate_rsi
    ):
        start_time = 1_700_000_000
        get_klines.return_value = [
            {
                "time": start_time + index * backtest._CANDLE_INTERVAL_SECONDS,
                "open": 100,
                "high": 103,
                "low": 99.5,
                "close": 100,
                "volume": 100
            }
            for index in range(120)
        ]

        result = backtest.run_backtest()

        self.assertGreater(result["inSample"]["totalTrades"], 0)
        self.assertGreater(result["outOfSample"]["totalTrades"], 0)
        self.assertEqual(result["assumptions"]["feePerSidePercentage"], 0.05)
        self.assertEqual(result["outOfSample"]["winningTrades"], result["outOfSample"]["totalTrades"])


if __name__ == "__main__":
    unittest.main()
