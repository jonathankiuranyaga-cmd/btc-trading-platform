import os
import re
import sqlite3
import logging
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path


_CANDLE_INTERVAL_MS = 3 * 60 * 1000
logger = logging.getLogger(__name__)


class PaperTradeService:
    def __init__(self, db_path=None):
        default_path = Path(__file__).resolve().parents[2] / "data" / "paper_trades.sqlite3"
        configured_path = db_path or os.getenv("PAPER_TRADE_DB_PATH")
        self.db_path = Path(configured_path).expanduser() if configured_path else default_path
        if not self.db_path.is_absolute():
            self.db_path = default_path.parents[1] / self.db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    @contextmanager
    def _connection(self):
        connection = sqlite3.connect(self.db_path, timeout=15)
        connection.row_factory = sqlite3.Row
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def _initialize(self):
        with self._connection() as connection:
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute("""
                CREATE TABLE IF NOT EXISTS paper_trades (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    symbol TEXT NOT NULL,
                    direction TEXT NOT NULL,
                    opened_at TEXT NOT NULL,
                    opened_at_ms INTEGER NOT NULL,
                    entry_price REAL NOT NULL,
                    entry_zone_low REAL NOT NULL,
                    entry_zone_high REAL NOT NULL,
                    stop_loss REAL NOT NULL,
                    take_profit1 REAL NOT NULL,
                    confidence_score INTEGER NOT NULL,
                    status TEXT NOT NULL,
                    outcome_reason TEXT,
                    closed_at TEXT,
                    closed_at_ms INTEGER,
                    exit_price REAL,
                    return_percent REAL
                )
            """)
            connection.execute("""
                CREATE INDEX IF NOT EXISTS paper_trades_opened_at_idx
                ON paper_trades(opened_at)
            """)
            connection.execute("""
                CREATE TABLE IF NOT EXISTS paper_signal_state (
                    symbol TEXT PRIMARY KEY,
                    direction TEXT NOT NULL,
                    signal_day TEXT NOT NULL
                )
            """)

    @staticmethod
    def _day_end_ms(opened_at_ms):
        opened_day = datetime.fromtimestamp(opened_at_ms / 1000, timezone.utc).date()
        next_day = datetime.combine(opened_day + timedelta(days=1), time.min, timezone.utc)
        return int(next_day.timestamp() * 1000)

    @staticmethod
    def _pnl_percent(direction, entry_price, exit_price):
        signed_move = exit_price - entry_price if direction == "LONG" else entry_price - exit_price
        return round(signed_move / entry_price * 100, 4)

    @staticmethod
    def _entry_zone(signal):
        prices = re.findall(r"[\d,.]+", str(signal.get("entryZone", "")))
        parsed = [float(price.replace(",", "")) for price in prices[:2]]
        if len(parsed) == 2 and all(price > 0 for price in parsed):
            return min(parsed), max(parsed)

        current_price = float(signal.get("currentPrice", 0))
        if current_price > 0:
            return current_price, current_price
        return None

    @staticmethod
    def _close_trade(connection, trade, status, reason, exit_price, closed_at_ms):
        return_percent = PaperTradeService._pnl_percent(
            trade["direction"],
            trade["entry_price"],
            exit_price
        )
        connection.execute("""
            UPDATE paper_trades
            SET status = ?, outcome_reason = ?, closed_at = ?, closed_at_ms = ?,
                exit_price = ?, return_percent = ?
            WHERE id = ?
        """, (
            status,
            reason,
            datetime.fromtimestamp(closed_at_ms / 1000, timezone.utc).isoformat(),
            closed_at_ms,
            exit_price,
            return_percent,
            trade["id"]
        ))
        return {
            "type": "paper_trade_closed",
            "trade": {
                "id": trade["id"],
                "symbol": trade["symbol"],
                "direction": trade["direction"],
                "entry_price": trade["entry_price"],
                "status": status,
                "outcome_reason": reason,
                "exit_price": exit_price,
                "return_percent": return_percent
            }
        }

    def _evaluate_open_trades(self, connection, candles, now_ms):
        events = []
        trades = connection.execute(
            "SELECT * FROM paper_trades WHERE status = 'OPEN'"
        ).fetchall()
        ordered_candles = sorted(candles, key=lambda candle: candle["time"])

        for trade in trades:
            cutoff_ms = self._day_end_ms(trade["opened_at_ms"])
            first_full_candle_ms = (
                (trade["opened_at_ms"] + _CANDLE_INTERVAL_MS - 1) // _CANDLE_INTERVAL_MS
            ) * _CANDLE_INTERVAL_MS

            for candle in ordered_candles:
                candle_start_ms = int(candle["time"]) * 1000
                if candle_start_ms < first_full_candle_ms or candle_start_ms >= cutoff_ms:
                    continue

                if trade["direction"] == "LONG":
                    stop_hit = candle["low"] <= trade["stop_loss"]
                    target_hit = candle["high"] >= trade["take_profit1"]
                else:
                    stop_hit = candle["high"] >= trade["stop_loss"]
                    target_hit = candle["low"] <= trade["take_profit1"]

                if stop_hit and target_hit:
                    events.append(self._close_trade(
                        connection, trade, "LOSS", "STOP_AND_TP1_SAME_CANDLE",
                        trade["stop_loss"], min(candle_start_ms + _CANDLE_INTERVAL_MS, now_ms, cutoff_ms)
                    ))
                    break
                if stop_hit:
                    events.append(self._close_trade(
                        connection, trade, "LOSS", "STOP_LOSS",
                        trade["stop_loss"], min(candle_start_ms + _CANDLE_INTERVAL_MS, now_ms, cutoff_ms)
                    ))
                    break
                if target_hit:
                    events.append(self._close_trade(
                        connection, trade, "WIN", "TAKE_PROFIT_1",
                        trade["take_profit1"], min(candle_start_ms + _CANDLE_INTERVAL_MS, now_ms, cutoff_ms)
                    ))
                    break

            else:
                if now_ms >= cutoff_ms:
                    eligible_closes = [
                        candle for candle in ordered_candles
                        if first_full_candle_ms <= int(candle["time"]) * 1000
                        and int(candle["time"]) * 1000 + _CANDLE_INTERVAL_MS <= cutoff_ms
                    ]
                    exit_price = eligible_closes[-1]["close"] if eligible_closes else trade["entry_price"]
                    return_percent = self._pnl_percent(trade["direction"], trade["entry_price"], exit_price)
                    status = "WIN" if return_percent > 0 else "LOSS" if return_percent < 0 else "BREAKEVEN"
                    events.append(self._close_trade(
                        connection, trade, status, "UTC_DAY_END", exit_price, cutoff_ms
                    ))
        return events

    def _open_signal_trade(self, connection, signal, today, now_ms, events):
        signal = signal or {}
        direction = signal.get("direction", "WAIT")
        symbol = signal.get("symbol", "BTCUSDT")
        if direction not in ("LONG", "SHORT"):
            connection.execute("""
                INSERT INTO paper_signal_state(symbol, direction, signal_day)
                VALUES (?, ?, ?)
                ON CONFLICT(symbol) DO UPDATE SET
                    direction = excluded.direction,
                    signal_day = excluded.signal_day
            """, (symbol, "WAIT", today))
            return

        zone = self._entry_zone(signal)
        if zone is None:
            return
        zone_low, zone_high = zone
        entry_price = (zone_low + zone_high) / 2
        stop_loss = float(signal.get("stopLoss", 0))
        take_profit1 = float(signal.get("takeProfit1", 0))
        if direction == "LONG" and not stop_loss < entry_price < take_profit1:
            return
        if direction == "SHORT" and not take_profit1 < entry_price < stop_loss:
            return

        previous = connection.execute(
            "SELECT direction, signal_day FROM paper_signal_state WHERE symbol = ?",
            (symbol,)
        ).fetchone()
        new_signal_event = (
            previous is None
            or previous["direction"] != direction
            or previous["signal_day"] != today
        )

        if new_signal_event:
            same_direction_open = connection.execute("""
                SELECT 1 FROM paper_trades
                WHERE symbol = ? AND direction = ? AND status = 'OPEN'
                LIMIT 1
            """, (symbol, direction)).fetchone()
            if same_direction_open is None:
                cursor = connection.execute("""
                    INSERT INTO paper_trades (
                        symbol, direction, opened_at, opened_at_ms, entry_price,
                        entry_zone_low, entry_zone_high, stop_loss, take_profit1,
                        confidence_score, status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')
                """, (
                    symbol,
                    direction,
                    datetime.fromtimestamp(now_ms / 1000, timezone.utc).isoformat(),
                    now_ms,
                    entry_price,
                    zone_low,
                    zone_high,
                    stop_loss,
                    take_profit1,
                    int(signal.get("confidenceScore", 0))
                ))
                events.append({
                    "type": "paper_trade_opened",
                    "trade": {
                        "id": cursor.lastrowid,
                        "symbol": symbol,
                        "direction": direction,
                        "entry_price": entry_price,
                        "entry_zone_low": zone_low,
                        "entry_zone_high": zone_high,
                        "stop_loss": stop_loss,
                        "take_profit1": take_profit1,
                        "confidence_score": int(signal.get("confidenceScore", 0))
                    }
                })

        connection.execute("""
            INSERT INTO paper_signal_state(symbol, direction, signal_day)
            VALUES (?, ?, ?)
            ON CONFLICT(symbol) DO UPDATE SET
                direction = excluded.direction,
                signal_day = excluded.signal_day
        """, (symbol, direction, today))

    def process_cycle(self, signal, candles, data_is_live, now_ms=None, on_event=None):
        now_ms = now_ms or int(datetime.now(timezone.utc).timestamp() * 1000)
        today = datetime.fromtimestamp(now_ms / 1000, timezone.utc).date().isoformat()
        if not data_is_live or not candles:
            return self.get_daily_report(today, now_ms)

        events = []
        with self._connection() as connection:
            events.extend(self._evaluate_open_trades(connection, candles, now_ms))
            self._open_signal_trade(connection, signal, today, now_ms, events)
        if on_event:
            for event in events:
                try:
                    on_event(event)
                except Exception:
                    logger.exception("Paper trade event notification failed")
        return self.get_daily_report(today, now_ms)

    def get_daily_report(self, day=None, now_ms=None):
        if day is None:
            now_ms = now_ms or int(datetime.now(timezone.utc).timestamp() * 1000)
            day = datetime.fromtimestamp(now_ms / 1000, timezone.utc).date().isoformat()

        with self._connection() as connection:
            trades = connection.execute("""
                SELECT id, symbol, direction, opened_at, entry_price, entry_zone_low,
                       entry_zone_high, stop_loss, take_profit1, confidence_score,
                       status, outcome_reason, closed_at, exit_price, return_percent
                FROM paper_trades
                WHERE substr(opened_at, 1, 10) = ?
                ORDER BY opened_at DESC
            """, (day,)).fetchall()

        records = [dict(trade) for trade in trades]
        wins = sum(trade["status"] == "WIN" for trade in records)
        losses = sum(trade["status"] == "LOSS" for trade in records)
        breakeven = sum(trade["status"] == "BREAKEVEN" for trade in records)
        open_trades = sum(trade["status"] == "OPEN" for trade in records)
        resolved = wins + losses
        returns = [trade["return_percent"] for trade in records if trade["return_percent"] is not None]

        return {
            "date": day,
            "timezone": "UTC",
            "summary": {
                "totalTrades": len(records),
                "wins": wins,
                "losses": losses,
                "breakeven": breakeven,
                "openTrades": open_trades,
                "resolvedTrades": resolved,
                "winRatePercentage": round(wins / resolved * 100, 2) if resolved else None,
                "totalReturnPercent": round(sum(returns), 4)
            },
            "trades": records
        }


paper_trade_service = PaperTradeService()
