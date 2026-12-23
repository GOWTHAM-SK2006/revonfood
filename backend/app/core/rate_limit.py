import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional

from fastapi import HTTPException, Request, status

from app.core.config import get_settings

settings = get_settings()

try:
    import redis as redis_lib
except ImportError:  # pragma: no cover
    redis_lib = None


class RateLimiter:
    """Sliding-window rate limiter using Redis when REDIS_URL is configured, else in-memory."""

    def __init__(self) -> None:
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._redis = None
        if settings.REDIS_URL and redis_lib is not None:
            try:
                client = redis_lib.from_url(settings.REDIS_URL, decode_responses=True)
                client.ping()
                self._redis = client
            except Exception:
                self._redis = None

    def check(self, key: str, limit: int, window_seconds: int) -> None:
        if self._redis is not None:
            redis_key = f"rl:{key}"
            now = int(time.time())
            window_bucket = f"{redis_key}:{now // window_seconds}"
            try:
                pipe = self._redis.pipeline()
                pipe.incr(window_bucket)
                pipe.expire(window_bucket, window_seconds + 2)
                count, _ = pipe.execute()
                if int(count) > limit:
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail="Too many requests. Please slow down and try again.",
                    )
                return
            except HTTPException:
                raise
            except Exception:
                pass  # fallback to memory if Redis briefly fails

        now_f = time.monotonic()
        with self._lock:
            q = self._buckets[key]
            cutoff = now_f - window_seconds
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please slow down and try again.",
                )
            q.append(now_f)


rate_limiter = RateLimiter()


def limit_requests(bucket: str, limit: int, window_seconds: int = 60):
    def dependency(request: Request) -> None:
        # Disable overly aggressive limits during automated tests unless explicitly triggered
        client_ip = (
            request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
            or (request.client.host if request.client else "unknown")
        )
        rate_limiter.check(f"{bucket}:{client_ip}", limit=limit, window_seconds=window_seconds)

    return dependency


class SimpleCache:
    """Lightweight Redis-backed cache with in-memory TTL fallback."""

    def __init__(self) -> None:
        self._mem: Dict[str, tuple[float, str]] = {}
        self._lock = threading.Lock()
        self._redis = rate_limiter._redis

    def get(self, key: str) -> Optional[str]:
        if self._redis is not None:
            try:
                return self._redis.get(f"cache:{key}")
            except Exception:
                pass
        with self._lock:
            entry = self._mem.get(key)
            if not entry:
                return None
            exp, val = entry
            if time.monotonic() > exp:
                del self._mem[key]
                return None
            return val

    def set(self, key: str, value: str, ttl_seconds: int = 60) -> None:
        if self._redis is not None:
            try:
                self._redis.setex(f"cache:{key}", ttl_seconds, value)
                return
            except Exception:
                pass
        with self._lock:
            self._mem[key] = (time.monotonic() + ttl_seconds, value)

    def delete_prefix(self, prefix: str) -> None:
        if self._redis is not None:
            try:
                for k in self._redis.scan_iter(f"cache:{prefix}*"):
                    self._redis.delete(k)
            except Exception:
                pass
        with self._lock:
            for k in [k for k in self._mem if k.startswith(prefix)]:
                del self._mem[k]


cache = SimpleCache()

