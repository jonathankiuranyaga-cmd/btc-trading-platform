import os
from dotenv import load_dotenv

load_dotenv()

PORT = int(os.getenv("PORT", 8000))
BINANCE_API_URL = os.getenv("BINANCE_API_URL", "https://api.binance.com")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
OPENAI_NEWS_MODEL = os.getenv("OPENAI_NEWS_MODEL") or "gpt-6-luna"
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "")
DEFAULT_SYMBOL = os.getenv("DEFAULT_SYMBOL", "BTCUSDT")
DEFAULT_RISK_PERCENT = float(os.getenv("DEFAULT_RISK_PERCENT", 1.0))
