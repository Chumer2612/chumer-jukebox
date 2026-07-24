from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import List
import json
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ws", tags=["websocket"])

class ConnectionManager:
    def __init__(self):
        self.public_connections: List[WebSocket] = []
        self.admin_connections: List[WebSocket] = []
        self.player_connections: List[WebSocket] = []

    async def connect_public(self, websocket: WebSocket):
        await websocket.accept()
        self.public_connections.append(websocket)

    def disconnect_public(self, websocket: WebSocket):
        if websocket in self.public_connections:
            self.public_connections.remove(websocket)

    async def broadcast_public(self, message: dict):
        for connection in self.public_connections:
            try:
                await connection.send_json(message)
            except Exception as e:
                logger.error(f"Error broadcasting to public ws: {e}")
                self.disconnect_public(connection)

    async def connect_player(self, websocket: WebSocket):
        await websocket.accept()
        self.player_connections.append(websocket)

    def disconnect_player(self, websocket: WebSocket):
        if websocket in self.player_connections:
            self.player_connections.remove(websocket)

    async def send_player_command(self, websocket: WebSocket, command: str, data: dict = {}):
        try:
            await websocket.send_json({"event": f"command.{command}", "data": data})
        except Exception as e:
            logger.error(f"Error sending command to player: {e}")
            self.disconnect_player(websocket)

manager = ConnectionManager()

@router.websocket("/public")
async def websocket_public_endpoint(websocket: WebSocket):
    await manager.connect_public(websocket)
    try:
        while True:
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect_public(websocket)

import uuid
from src.services.player_state import PlayerStateService

@router.websocket("/player")
async def websocket_player_endpoint(websocket: WebSocket, token: str = None):
    # MVP: Basic token check. In prod, verify signature.
    import os
    expected_token = os.getenv("PLAYER_SIGNING_SECRET", "dev_player_secret")
    if token != expected_token:
        await websocket.close(code=1008)
        return
        
    await manager.connect_player(websocket)
    instance_id = str(uuid.uuid4())
    logger.info(f"Player {instance_id} connected")
    
    has_lease = await PlayerStateService.acquire_lease(instance_id)
    if not has_lease:
        logger.warning(f"Player {instance_id} connected but another player holds the lease.")
        
    try:
        while True:
            msg = await websocket.receive_json()
            event = msg.get("event")
            
            if event == "player.heartbeat":
                # Renew lease
                await PlayerStateService.acquire_lease(instance_id)
                await PlayerStateService.update_state(instance_id, "IDLE")
            elif event == "track.finished":
                # Handle track progression here or publish to a redis pub/sub queue for the worker
                pass
                
    except WebSocketDisconnect:
        logger.info(f"Player {instance_id} disconnected")
        await PlayerStateService.release_lease(instance_id)
        manager.disconnect_player(websocket)
