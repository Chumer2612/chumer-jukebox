from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text, Float, JSON
from sqlalchemy.sql import func
from src.db.models.base import Base

class User(Base):
    __tablename__ = 'users'

    id = Column(Integer, primary_key=True, index=True)
    display_name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=True)
    password_hash = Column(String(255), nullable=True)
    role = Column(String(50), default="viewer")
    provider = Column(String(50), nullable=True)
    provider_user_id = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

class Session(Base):
    __tablename__ = 'sessions'

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=True)
    session_hash = Column(String(255), unique=True, index=True, nullable=False)
    ip_hash = Column(String(255), nullable=False)
    user_agent_hash = Column(String(255), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    revoked_at = Column(DateTime(timezone=True), nullable=True)

class Track(Base):
    __tablename__ = 'tracks'

    id = Column(Integer, primary_key=True, index=True)
    provider = Column(String(50), nullable=False)
    provider_track_id = Column(String(255), nullable=False, unique=True)
    canonical_url = Column(String(500), nullable=False)
    title = Column(String(255), nullable=False)
    artist_or_channel = Column(String(255), nullable=False)
    thumbnail_url = Column(String(500), nullable=True)
    duration_seconds = Column(Integer, nullable=False)
    is_embeddable = Column(Boolean, default=True)
    is_live = Column(Boolean, default=False)
    metadata_json = Column(JSON, nullable=True)
    last_validated_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class MusicRequest(Base):
    __tablename__ = 'music_requests'

    id = Column(Integer, primary_key=True, index=True)
    requester_id = Column(Integer, ForeignKey('users.id'), nullable=True)
    track_id = Column(Integer, ForeignKey('tracks.id'), nullable=False)
    status = Column(String(50), default="PENDING")
    rejection_reason = Column(Text, nullable=True)
    source_ip_hash = Column(String(255), nullable=True)
    requested_at = Column(DateTime(timezone=True), server_default=func.now())
    approved_at = Column(DateTime(timezone=True), nullable=True)
    approved_by = Column(Integer, ForeignKey('users.id'), nullable=True)

class QueueItem(Base):
    __tablename__ = 'queue_items'

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(Integer, ForeignKey('music_requests.id'), nullable=False)
    position = Column(Integer, nullable=False)
    priority = Column(Integer, default=0)
    vote_score = Column(Integer, default=0)
    queued_at = Column(DateTime(timezone=True), server_default=func.now())
    started_at = Column(DateTime(timezone=True), nullable=True)
    finished_at = Column(DateTime(timezone=True), nullable=True)

class PlaybackSession(Base):
    __tablename__ = 'playback_sessions'

    id = Column(Integer, primary_key=True, index=True)
    track_id = Column(Integer, ForeignKey('tracks.id'), nullable=False)
    player_instance_id = Column(String(255), nullable=False)
    status = Column(String(50), nullable=False)
    position_seconds = Column(Integer, default=0)
    started_at = Column(DateTime(timezone=True), server_default=func.now())
    finished_at = Column(DateTime(timezone=True), nullable=True)
    error_message = Column(Text, nullable=True)

class Vote(Base):
    __tablename__ = 'votes'

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey('users.id'), nullable=True)
    queue_item_id = Column(Integer, ForeignKey('queue_items.id'), nullable=False)
    vote_type = Column(String(50), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class Ban(Base):
    __tablename__ = 'bans'

    id = Column(Integer, primary_key=True, index=True)
    ban_type = Column(String(50), nullable=False) # user, session, ip_hash, video, channel, word
    target_hash_or_id = Column(String(255), nullable=False)
    reason = Column(Text, nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    created_by = Column(Integer, ForeignKey('users.id'), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class Setting(Base):
    __tablename__ = 'settings'

    key = Column(String(100), primary_key=True)
    value_json = Column(JSON, nullable=False)
    updated_by = Column(Integer, ForeignKey('users.id'), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

class AuditLog(Base):
    __tablename__ = 'audit_logs'

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey('users.id'), nullable=True)
    action = Column(String(100), nullable=False)
    target_type = Column(String(100), nullable=False)
    target_id = Column(String(255), nullable=False)
    old_value_json = Column(JSON, nullable=True)
    new_value_json = Column(JSON, nullable=True)
    ip_hash = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
