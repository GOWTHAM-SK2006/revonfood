from typing import Dict, List
from fastapi import WebSocket


class OrderConnectionManager:
    def __init__(self) -> None:
        self.active: Dict[str, List[WebSocket]] = {}

    async def connect(self, order_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active.setdefault(order_id, []).append(websocket)

    def disconnect(self, order_id: str, websocket: WebSocket) -> None:
        if order_id in self.active:
            self.active[order_id] = [ws for ws in self.active[order_id] if ws is not websocket]
            if not self.active[order_id]:
                del self.active[order_id]

    async def broadcast_order(self, order_id: str, payload: dict) -> None:
        for ws in list(self.active.get(order_id, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(order_id, ws)


ws_manager = OrderConnectionManager()

