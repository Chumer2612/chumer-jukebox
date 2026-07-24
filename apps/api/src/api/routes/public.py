from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List

from src.db.session import get_db
from src.schemas.public import SearchResponse, MusicRequestCreate, QueueItemResponse, NowPlayingResponse
from src.services.youtube import YouTubeService
from src.db.models import Track, MusicRequest, QueueItem

router = APIRouter(prefix="/api/public", tags=["public"])

@router.get("/search", response_model=List[SearchResponse])
async def search_tracks(q: str):
    """
    Search for tracks via YouTube API.
    """
    if len(q) < 3:
        return []
    
    # If the user pasted a direct link, try to resolve it first
    video_id = YouTubeService.extract_video_id(q)
    if video_id:
        try:
            meta = await YouTubeService.get_metadata(video_id)
            return [SearchResponse(
                provider="youtube",
                provider_track_id=meta["provider_track_id"],
                title=meta["title"],
                artist_or_channel=meta["artist_or_channel"],
                thumbnail_url=meta["thumbnail_url"]
            )]
        except HTTPException:
            pass # fallback to search if failed
            
    results = await YouTubeService.search(q, max_results=5)
    return [SearchResponse(**res) for res in results]

@router.post("/requests")
async def create_request(req: MusicRequestCreate, db: AsyncSession = Depends(get_db)):
    """
    Submit a new music request.
    """
    # 1. Validate URL/ID
    video_id = YouTubeService.extract_video_id(req.url_or_id)
    if not video_id:
        # Assuming they passed a raw ID
        video_id = req.url_or_id
        
    # 2. Get/Validate Metadata
    meta = await YouTubeService.get_metadata(video_id)
    
    # 3. Check Duration Limit (MVP: hardcoded to 8 mins, later fetch from Settings DB)
    MAX_DURATION = 480 
    if meta["duration_seconds"] > MAX_DURATION:
        raise HTTPException(status_code=400, detail="A música excede a duração permitida (8 minutos).")
        
    # 4. Check if track exists or create it
    result = await db.execute(select(Track).where(Track.provider_track_id == video_id))
    track = result.scalars().first()
    
    if not track:
        track = Track(
            provider="youtube",
            provider_track_id=video_id,
            canonical_url=meta["canonical_url"],
            title=meta["title"],
            artist_or_channel=meta["artist_or_channel"],
            thumbnail_url=meta["thumbnail_url"],
            duration_seconds=meta["duration_seconds"],
            is_embeddable=meta["is_embeddable"],
            is_live=meta["is_live"],
            metadata_json=meta["metadata_json"]
        )
        db.add(track)
        await db.commit()
        await db.refresh(track)
        
    # 5. Create Request (Pending by default based on APPROVAL_MODE)
    import os
    approval_mode = os.getenv("APPROVAL_MODE", "manual")
    initial_status = "PENDING" if approval_mode == "manual" else "APPROVED"
    
    music_req = MusicRequest(
        track_id=track.id,
        status=initial_status,
        # requester_id=None (Anonymous for now)
    )
    db.add(music_req)
    await db.commit()
    await db.refresh(music_req)
    
    # If auto-approved, add to queue
    if initial_status == "APPROVED":
        # Get current max position
        pos_result = await db.execute(select(QueueItem).order_by(QueueItem.position.desc()).limit(1))
        last_item = pos_result.scalars().first()
        next_pos = (last_item.position + 1) if last_item else 1
        
        queue_item = QueueItem(
            request_id=music_req.id,
            position=next_pos
        )
        db.add(queue_item)
        await db.commit()
        
    return {"message": "Pedido adicionado." if initial_status == "APPROVED" else "Aguardando aprovação.", "request_id": music_req.id}

@router.get("/queue", response_model=List[QueueItemResponse])
async def get_queue(db: AsyncSession = Depends(get_db)):
    """
    Get the current active queue.
    """
    # Just returning an empty list for now, will implement join later
    return []

@router.get("/now-playing")
async def get_now_playing(db: AsyncSession = Depends(get_db)):
    """
    Get currently playing track info.
    """
    return None
