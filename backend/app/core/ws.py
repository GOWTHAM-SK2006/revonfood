import asyncio
import json
from typing import Dict, List, Optional

from fastapi import WebSocket

from app.core.config import get_settings
from app.core.logging_config import logger

settings = get_settings()

try:
    import redis.asyncio as aioredis
except ImportError:  # pragma: no cover
    aioredis = None


class RealtimeManager:
    """
    Channel-based WebSocket manager supporting:
      - order:{order_id}
      - restaurant:{restaurant_id}
      - delivery:{partner_user_id}
      - user:{user_id}
      - admin:global
    Uses Redis Pub/Sub for cross-instance fan-out when REDIS_URL is configured.
    """

    def __init__(self) -> None:
        self.channels: Dict[str, List[WebSocket]] = {}
        self._redis = None
        self._pubsub = None
        self._listener_task: Optional[asyncio.Task] = None

    async def start(self) -> None:
        if not settings.REDIS_URL or aioredis is None:
            return
        try:
            self._redis = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
            await self._redis.ping()
            self._pubsub = self._redis.pubsub()
            await self._pubsub.psubscribe("revon:ws:*")
            self._listener_task = asyncio.create_task(self._listen_redis())
            logger.info("WebSocket Redis Pub/Sub connected")
        except Exception as exc:
            logger.warning(f"Redis Pub/Sub unavailable; falling back to local memory WS: {exc}")
            self._redis = None
            self._pubsub = None

    async def stop(self) -> None:
        if self._listener_task:
            self._listener_task.cancel()
            try:
                await self._listener_task
            except asyncio.CancelledError:
                pass
            self._listener_task = None
        for sockets in list(self.channels.values()):
            for ws in list(sockets):
                try:
                    await ws.close(code=1001, reason="Server shutting down")
                except Exception:
                    pass
        self.channels.clear()
        if self._pubsub:
            try:
                if hasattr(self._pubsub, "aclose"):
                    await self._pubsub.aclose()
                else:
                    await self._pubsub.close()
            finally:
                self._pubsub = None
        if self._redis:
            try:
                if hasattr(self._redis, "aclose"):
                    await self._redis.aclose()
                else:
                    await self._redis.close()
            finally:
                self._redis = None

    async def _listen_redis(self) -> None:
        assert self._pubsub is not None
        try:
            async for message in self._pubsub.listen():
                if message.get("type") != "pmessage":
                    continue
                raw_channel: str = message["channel"]
                channel = raw_channel.removeprefix("revon:ws:")
                data = json.loads(message["data"])
                await self._deliver_local(channel, data)
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            logger.warning(f"Redis WS listener error: {exc}")

    async def connect(self, channel: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.channels.setdefault(channel, []).append(websocket)

    def disconnect(self, channel: str, websocket: WebSocket) -> None:
        if channel in self.channels:
            self.channels[channel] = [ws for ws in self.channels[channel] if ws is not websocket]
            if not self.channels[channel]:
                del self.channels[channel]

    async def _deliver_local(self, channel: str, payload: dict) -> None:
        for ws in list(self.channels.get(channel, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(channel, ws)

    async def publish(self, channel: str, payload: dict) -> None:
        if self._redis is not None:
            try:
                await self._redis.publish(f"revon:ws:{channel}", json.dumps(payload, default=str))
                return
            except Exception:
                pass
        await self._deliver_local(channel, payload)

    async def broadcast_order(self, order_id: str, payload: dict) -> None:
        await self.publish(f"order:{order_id}", payload)

    async def broadcast_restaurant(self, restaurant_id: str, payload: dict) -> None:
        await self.publish(f"restaurant:{restaurant_id}", payload)

    async def broadcast_delivery(self, partner_user_id: str, payload: dict) -> None:
        await self.publish(f"delivery:{partner_user_id}", payload)

    async def broadcast_user(self, user_id: str, payload: dict) -> None:
        await self.publish(f"user:{user_id}", payload)

    async def broadcast_admin(self, payload: dict) -> None:
        await self.publish("admin:global", payload)


ws_manager = RealtimeManager()
