import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://musicbot:musicbot_dev@localhost:5432/musicbot")
# We use synchronous engine for FastAPI routes to simplify the MVP, 
# although asyncpg can be used with async session. The spec mentions asyncpg in requirements, 
# but synchronous sqlalchemy is often simpler for standard endpoints unless specifically required.
# Let's use async setup since asyncpg is in requirements.

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

# Async engine needs postgresql+asyncpg://
async_db_url = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://")

engine = create_async_engine(async_db_url, echo=False)
AsyncSessionLocal = async_sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
