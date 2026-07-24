from pydantic import BaseModel
from typing import Optional, List

class SearchResponse(BaseModel):
    provider: str
    provider_track_id: str
    title: str
    artist_or_channel: str
    thumbnail_url: Optional[str] = None

class MusicRequestCreate(BaseModel):
    url_or_id: str

class QueueItemResponse(BaseModel):
    id: int
    position: int
    title: str
    artist: str
    thumbnail: Optional[str] = None
    duration_seconds: int
    requester: str
    status: str

class NowPlayingResponse(BaseModel):
    title: str
    artist: str
    thumbnail: Optional[str] = None
    duration_seconds: int
    position_seconds: int
    requester: str
    status: str
