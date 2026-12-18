import logging
import re
import threading
import time

import requests

from app.config import X_BEARER_TOKEN


logger = logging.getLogger(__name__)


class XService:
    endpoint = "https://api.x.com/2/tweets/search/recent"
    search_query = "(bitcoin OR BTC OR #Bitcoin) lang:en -is:retweet"
    cache_seconds = 300
    minimum_signal_posts = 10
    bullish_terms = {
        "adoption", "breakout", "bullish", "buy", "higher", "long", "pump",
        "rally", "surge", "uptrend",
    }
    bearish_terms = {
        "bearish", "breakdown", "crash", "dump", "lower", "sell", "short",
        "downtrend", "liquidation", "plunge",
    }

    def __init__(self, bearer_token):
        self.bearer_token = bearer_token.strip()
        self._lock = threading.Lock()
        self._tweets = []
        self._last_attempt = 0.0
        self._updated_at = None
        self._last_error = None

    @classmethod
    def _score_text(cls, text):
        words = set(re.findall(r"[a-z]+", text.lower()))
        bullish = len(words & cls.bullish_terms)
        bearish = len(words & cls.bearish_terms)
        if bullish == bearish:
            return "NEUTRAL", 0
        sentiment = "BULLISH" if bullish > bearish else "BEARISH"
        score = round(100 * (bullish - bearish) / max(bullish + bearish, 1))
        return sentiment, score

    def _refresh(self):
        with self._lock:
            if not self.bearer_token:
                self._last_error = "Configure X_BEARER_TOKEN to enable X posts."
                return
            if time.monotonic() - self._last_attempt < self.cache_seconds:
                return

            self._last_attempt = time.monotonic()
            try:
                response = requests.get(
                    self.endpoint,
                    headers={"Authorization": f"Bearer {self.bearer_token}"},
                    params={
                        "query": self.search_query,
                        "max_results": 100,
                        "tweet.fields": "created_at,lang,author_id,public_metrics",
                        "user.fields": "name,username",
                        "expansions": "author_id",
                    },
                    timeout=10,
                )
                response.raise_for_status()
                body = response.json()
                if not isinstance(body, dict) or not isinstance(body.get("data", []), list):
                    raise ValueError("X API returned an invalid recent-search response.")

                users = {
                    user["id"]: user
                    for user in body.get("includes", {}).get("users", [])
                    if isinstance(user, dict) and isinstance(user.get("id"), str)
                }
                tweets = []
                for post in body.get("data", []):
                    if not isinstance(post, dict) or not isinstance(post.get("id"), str):
                        continue
                    text = post.get("text")
                    if not isinstance(text, str) or not text.strip():
                        continue
                    sentiment, score = self._score_text(text)
                    user = users.get(post.get("author_id"), {})
                    username = user.get("username", "unknown")
                    tweets.append({
                        "id": post["id"],
                        "name": user.get("name", "X user"),
                        "author": f"@{username}",
                        "content": text,
                        "sentiment": sentiment,
                        "impact": "Unverified public post; sentiment is estimated from keywords only.",
                        "url": f"https://x.com/{username}/status/{post['id']}",
                        "timestamp": post.get("created_at"),
                        "publicMetrics": post.get("public_metrics", {}),
                    })

                self._tweets = tweets
                self._updated_at = int(time.time() * 1000)
                self._last_error = None
            except (requests.RequestException, ValueError, TypeError, KeyError) as error:
                self._last_error = f"{type(error).__name__}: X recent search failed."
                logger.warning("X recent search failed: %s", type(error).__name__)

    def get_tweets(self):
        self._refresh()
        with self._lock:
            return [dict(tweet) for tweet in self._tweets]

    def get_analysis(self):
        self._refresh()
        with self._lock:
            count = len(self._tweets)
            score = round(
                sum(self._score_text(tweet["content"])[1] for tweet in self._tweets) / count
            ) if count else 0
            sentiment = "BULLISH" if score >= 20 else "BEARISH" if score <= -20 else "NEUTRAL"
            return {
                "status": "live" if count else ("error" if self.bearer_token and self._last_error else "unavailable"),
                "sentiment": sentiment if count else "UNAVAILABLE",
                "score": score,
                "tweetsAnalyzed": count,
                "minimumPostsForSignal": self.minimum_signal_posts,
                "usedInSignal": count >= self.minimum_signal_posts,
                "updatedAt": self._updated_at,
                "lastError": self._last_error,
            }


x_service = XService(X_BEARER_TOKEN)
