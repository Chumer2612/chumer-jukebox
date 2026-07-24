from fastapi import APIRouter, HTTPException, Depends, status
import os
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from typing import List, Optional

from src.db.session import get_db
from src.db.models import User, MusicRequest, QueueItem, Track
from src.core.security import get_password_hash, verify_password, create_access_token, get_current_user
from src.api.routes.websocket import manager

router = APIRouter(prefix="/api/admin", tags=["admin"])

# Schemas
class SetupRequest(BaseModel):
    setup_token: str
    email: str
    password: str
    display_name: str

class LoginRequest(BaseModel):
    email: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

@router.post("/setup")
async def setup_admin(req: SetupRequest, db: AsyncSession = Depends(get_db)):
    expected_token = os.getenv("ADMIN_SETUP_TOKEN")
    if not expected_token or req.setup_token != expected_token:
        raise HTTPException(status_code=403, detail="Invalid setup token")
    
    # Check if any user exists
    result = await db.execute(select(User).limit(1))
    existing_user = result.scalars().first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Setup already completed")

    hashed_password = get_password_hash(req.password)
    new_user = User(
        email=req.email,
        password_hash=hashed_password,
        display_name=req.display_name,
        role="admin"
    )
    db.add(new_user)
    await db.commit()
    
    return {"message": "Admin user created successfully"}

@router.post("/login", response_model=TokenResponse)
async def login(req: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == req.email))
    user = result.scalars().first()
    
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
        
    access_token = create_access_token(data={"sub": str(user.id), "role": user.role})
    return {"access_token": access_token}


# --- Queue Management ---

@router.post("/requests/{req_id}/approve")
async def approve_request(req_id: int, db: AsyncSession = Depends(get_db), current_user: dict = Depends(get_current_user)):
    result = await db.execute(select(MusicRequest).where(MusicRequest.id == req_id))
    music_req = result.scalars().first()
    
    if not music_req or music_req.status != "PENDING":
        raise HTTPException(status_code=404, detail="Request not found or already processed")
        
    music_req.status = "APPROVED"
    music_req.approved_by = int(current_user["id"])
    
    # Add to queue
    pos_result = await db.execute(select(QueueItem).order_by(QueueItem.position.desc()).limit(1))
    last_item = pos_result.scalars().first()
    next_pos = (last_item.position + 1) if last_item else 1
    
    queue_item = QueueItem(
        request_id=music_req.id,
        position=next_pos
    )
    db.add(queue_item)
    await db.commit()
    
    # Broadcast to public ws
    await manager.broadcast_public({"event": "queue.updated"})
    
    return {"message": "Request approved"}

@router.post("/requests/{req_id}/reject")
async def reject_request(req_id: int, reason: str = "", db: AsyncSession = Depends(get_db), current_user: dict = Depends(get_current_user)):
    result = await db.execute(select(MusicRequest).where(MusicRequest.id == req_id))
    music_req = result.scalars().first()
    
    if not music_req or music_req.status != "PENDING":
        raise HTTPException(status_code=404, detail="Request not found or already processed")
        
    music_req.status = "REJECTED"
    music_req.rejection_reason = reason
    await db.commit()
    
    return {"message": "Request rejected"}


# --- Player Controls ---

@router.post("/playback/{command}")
async def control_playback(command: str, current_user: dict = Depends(get_current_user)):
    """
    Commands: play, pause, resume, skip, stop
    """
    valid_commands = ["play", "pause", "resume", "skip", "stop"]
    if command not in valid_commands:
        raise HTTPException(status_code=400, detail="Invalid command")
        
    if not manager.player_connections:
        raise HTTPException(status_code=400, detail="No player connected")
        
    # Send command to the first connected player (assumes 1 main player)
    player_ws = manager.player_connections[0]
    
    if command == "skip":
        # Usually backend fetches next track and sends 'play', but for MVP we send skip event
        await manager.send_player_command(player_ws, "skip")
    else:
        await manager.send_player_command(player_ws, command)
        
    return {"message": f"Command {command} sent to player"}

@router.get("/dashboard")
async def get_dashboard_stats(db: AsyncSession = Depends(get_db), current_user: dict = Depends(get_current_user)):
    # Simple stats
    req_count = await db.execute(select(MusicRequest).where(MusicRequest.status == "PENDING"))
    queue_count = await db.execute(select(QueueItem).where(QueueItem.finished_at == None))
    
    return {
        "pending_requests": len(req_count.scalars().all()),
        "active_queue": len(queue_count.scalars().all()),
        "players_connected": len(manager.player_connections)
    }
