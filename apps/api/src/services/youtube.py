import os
import re
import httpx
from urllib.parse import urlparse, parse_qs
from fastapi import HTTPException
import logging

logger = logging.getLogger(__name__)

YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "")
YOUTUBE_API_URL = "https://www.googleapis.com/youtube/v3"

class YouTubeService:
    @staticmethod
    def extract_video_id(url: str) -> str | None:
        """
        Extracts the canonical YouTube video ID from various URL formats.
        """
        # Formats:
        # youtube.com/watch?v=ID
        # youtu.be/ID
        # youtube.com/shorts/ID
        # youtube.com/embed/ID
        
        parsed = urlparse(url)
        
        if parsed.hostname in ("youtu.be", "www.youtu.be"):
            return parsed.path.lstrip("/")
            
        if parsed.hostname in ("youtube.com", "www.youtube.com", "m.youtube.com"):
            if parsed.path == "/watch":
                qs = parse_qs(parsed.query)
                return qs.get("v", [None])[0]
            if parsed.path.startswith(("/shorts/", "/embed/", "/v/")):
                return parsed.path.split("/")[2]
                
        # Bare ID (11 chars)
        if re.match(r"^[a-zA-Z0-9_-]{11}$", url):
            return url
            
        return None

    @staticmethod
    async def get_metadata(video_id: str) -> dict:
        """
        Fetches metadata for a video ID using YouTube Data API.
        """
        if not YOUTUBE_API_KEY:
            logger.warning("YOUTUBE_API_KEY is not set.")
            raise HTTPException(status_code=500, detail="YouTube API key not configured")

        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{YOUTUBE_API_URL}/videos",
                params={
                    "part": "snippet,contentDetails,status",
                    "id": video_id,
                    "key": YOUTUBE_API_KEY
                }
            )
            
            if response.status_code != 200:
                logger.error(f"YouTube API error: {response.text}")
                raise HTTPException(status_code=500, detail="Error connecting to YouTube")
                
            data = response.json()
            if not data.get("items"):
                raise HTTPException(status_code=404, detail="Video not found or unavailable")
                
            item = data["items"][0]
            
            # Check embeddability
            status = item.get("status", {})
            if not status.get("embeddable", False):
                raise HTTPException(status_code=400, detail="This video does not allow embedding")
                
            snippet = item.get("snippet", {})
            content_details = item.get("contentDetails", {})
            
            # Parse ISO 8601 duration
            duration_str = content_details.get("duration", "PT0S")
            duration_seconds = YouTubeService._parse_iso_duration(duration_str)
            
            is_live = snippet.get("liveBroadcastContent") == "live"
            
            # Get best thumbnail
            thumbnails = snippet.get("thumbnails", {})
            thumb_url = thumbnails.get("maxres", thumbnails.get("high", thumbnails.get("default", {}))).get("url")

            return {
                "provider": "youtube",
                "provider_track_id": video_id,
                "canonical_url": f"https://www.youtube.com/watch?v={video_id}",
                "title": snippet.get("title", "Unknown Title"),
                "artist_or_channel": snippet.get("channelTitle", "Unknown Channel"),
                "thumbnail_url": thumb_url,
                "duration_seconds": duration_seconds,
                "is_embeddable": True,
                "is_live": is_live,
                "metadata_json": item
            }

    @staticmethod
    async def search(query: str, max_results: int = 5) -> list[dict]:
        """
        Searches YouTube and returns a list of minimal metadata.
        """
        if not YOUTUBE_API_KEY:
             raise HTTPException(status_code=500, detail="YouTube API key not configured")

        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{YOUTUBE_API_URL}/search",
                params={
                    "part": "snippet",
                    "q": query,
                    "type": "video",
                    "maxResults": max_results,
                    "videoEmbeddable": "true",
                    "key": YOUTUBE_API_KEY
                }
            )
            
            if response.status_code != 200:
                logger.error(f"YouTube Search API error: {response.text}")
                raise HTTPException(status_code=500, detail="Error connecting to YouTube search")
                
            data = response.json()
            results = []
            for item in data.get("items", []):
                vid = item["id"].get("videoId")
                if not vid:
                    continue
                
                snippet = item.get("snippet", {})
                thumbnails = snippet.get("thumbnails", {})
                thumb_url = thumbnails.get("high", thumbnails.get("default", {})).get("url")
                
                results.append({
                    "provider": "youtube",
                    "provider_track_id": vid,
                    "title": snippet.get("title", ""),
                    "artist_or_channel": snippet.get("channelTitle", ""),
                    "thumbnail_url": thumb_url
                })
            return results

    @staticmethod
    def _parse_iso_duration(duration: str) -> int:
        """Parses ISO 8601 duration string into seconds."""
        # E.g., PT1H2M10S
        match = re.match(r'^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$', duration)
        if not match:
            return 0
        h, m, s = match.groups()
        h = int(h) if h else 0
        m = int(m) if m else 0
        s = int(s) if s else 0
        return h * 3600 + m * 60 + s
