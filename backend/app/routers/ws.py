from __future__ import annotations

import json
from collections import defaultdict
from typing import Dict, Set

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["websocket"])


class RoomManager:
    """Manages WebRTC signaling peers and live translated caption broadcasts per call room."""

    def __init__(self) -> None:
        self.rooms: Dict[str, Set[WebSocket]] = defaultdict(set)

    async def connect(self, room_id: str, websocket: WebSocket) -> int:
        await websocket.accept()
        self.rooms[room_id].add(websocket)
        return len(self.rooms[room_id])

    def disconnect(self, room_id: str, websocket: WebSocket) -> int:
        if room_id in self.rooms:
            self.rooms[room_id].discard(websocket)
            if not self.rooms[room_id]:
                del self.rooms[room_id]
                return 0
            return len(self.rooms[room_id])
        return 0

    async def broadcast(self, room_id: str, message: dict, sender: WebSocket | None = None) -> None:
        peers = list(self.rooms.get(room_id, set()))
        payload = json.dumps(message)
        for peer in peers:
            if sender is not None and peer is sender:
                continue
            try:
                await peer.send_text(payload)
            except Exception:
                self.disconnect(room_id, peer)


manager = RoomManager()


@router.websocket("/ws/call/{room_id}")
async def call_room_ws(websocket: WebSocket, room_id: str) -> None:
    peer_count = await manager.connect(room_id, websocket)
    await manager.broadcast(
        room_id,
        {"type": "peer-joined", "room_id": room_id, "peer_count": peer_count},
        sender=websocket,
    )
    try:
        await websocket.send_text(
            json.dumps({"type": "room-ready", "room_id": room_id, "peer_count": peer_count})
        )
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue
            await manager.broadcast(room_id, msg, sender=websocket)
    except WebSocketDisconnect:
        remaining = manager.disconnect(room_id, websocket)
        await manager.broadcast(
            room_id,
            {"type": "peer-left", "room_id": room_id, "peer_count": remaining},
        )


@router.websocket("/ws/game/{room_id}")
async def game_room_ws(websocket: WebSocket, room_id: str) -> None:
    channel = f"game:{room_id}"
    peer_count = await manager.connect(channel, websocket)
    await manager.broadcast(
        channel,
        {"type": "game-peer-joined", "room_id": room_id, "peer_count": peer_count},
        sender=websocket,
    )
    try:
        await websocket.send_text(
            json.dumps({"type": "game-ready", "room_id": room_id, "peer_count": peer_count})
        )
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue
            await manager.broadcast(channel, msg, sender=websocket)
    except WebSocketDisconnect:
        remaining = manager.disconnect(channel, websocket)
        await manager.broadcast(
            channel,
            {"type": "game-peer-left", "room_id": room_id, "peer_count": remaining},
        )
