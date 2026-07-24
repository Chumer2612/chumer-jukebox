import redis.asyncio as redis
import os
import json
import logging
from typing import Optional

logger = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
redis_client = redis.from_url(REDIS_URL)

class PlayerStateService:
    @staticmethod
    async def acquire_lease(instance_id: str, ttl: int = 15) -> bool:
        """
        Acquires or renews the main player lease in Redis.
        """
        # Set if not exists, or if we already own it, just update TTL
        current_owner = await redis_client.get("player_lease")
        if current_owner:
            current_owner = current_owner.decode("utf-8")
        
        if not current_owner or current_owner == instance_id:
            await redis_client.set("player_lease", instance_id, ex=ttl)
            return True
        return False

    @staticmethod
    async def release_lease(instance_id: str):
        """
        Releases the main player lease if we own it.
        """
        current_owner = await redis_client.get("player_lease")
        if current_owner and current_owner.decode("utf-8") == instance_id:
            await redis_client.delete("player_lease")
            
    @staticmethod
    async def update_state(instance_id: str, state: str, track_id: Optional[int] = None):
        """
        Updates the current state of the player.
        """
        data = {
            "status": state,
            "track_id": track_id
        }
        await redis_client.set(f"player_state:{instance_id}", json.dumps(data), ex=60)
        
    @staticmethod
    async def get_state(instance_id: str) -> dict:
        data = await redis_client.get(f"player_state:{instance_id}")
        if data:
            return json.loads(data)
        return {"status": "DISCONNECTED", "track_id": None}
