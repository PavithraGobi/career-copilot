"""
db.py
Async database engine, session factory, and FastAPI dependency for Supabase (PostgreSQL).

Connection notes:
- Supabase's pooled connection string (port 6543, PgBouncer transaction mode) does NOT support
  prepared statements reliably. We disable statement caching via `statement_cache_size=0` and
  set `prepared_statement_cache_size=0` so asyncpg never issues server-side prepares.
- For direct/session-mode connections (port 5432), prepared statements work fine, but the same
  settings are harmless there, so we keep one consistent config for both.
"""

from __future__ import annotations

import os
from collections.abc import AsyncGenerator
from functools import lru_cache

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from dotenv import load_dotenv
from sqlalchemy.orm import DeclarativeBase

# Load backend/.env before Settings reads DATABASE_URL, so uvicorn, seed_data.py and
# create_tables.py all pick it up without extra flags.
load_dotenv()


class Base(DeclarativeBase):
    """Shared declarative base for all ORM models (imported by models.py)."""
    pass


class Settings:
    """Minimal env-driven settings. Swap for pydantic-settings if config grows."""

    def __init__(self) -> None:
        raw_url = os.environ.get("DATABASE_URL")
        if not raw_url:
            raise RuntimeError(
                "DATABASE_URL is not set. Expected a Supabase Postgres connection string, "
                "e.g. postgresql+asyncpg://postgres:<password>@<host>:6543/postgres"
            )
        # Normalize to the asyncpg driver regardless of how the URL was supplied.
        if raw_url.startswith("postgresql://"):
            raw_url = raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)
        elif raw_url.startswith("postgres://"):
            raw_url = raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
        self.database_url: str = raw_url

        self.db_pool_size: int = int(os.environ.get("DB_POOL_SIZE", "5"))
        self.db_max_overflow: int = int(os.environ.get("DB_MAX_OVERFLOW", "10"))
        self.db_pool_timeout: int = int(os.environ.get("DB_POOL_TIMEOUT", "30"))
        self.db_pool_recycle: int = int(os.environ.get("DB_POOL_RECYCLE", "1800"))
        self.db_echo: bool = os.environ.get("DB_ECHO", "false").lower() == "true"


@lru_cache
def get_settings() -> Settings:
    return Settings()


def _build_engine() -> AsyncEngine:
    settings = get_settings()
    return create_async_engine(
        settings.database_url,
        echo=settings.db_echo,
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_timeout=settings.db_pool_timeout,
        pool_recycle=settings.db_pool_recycle,
        connect_args={
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
        },
    )


engine: AsyncEngine = _build_engine()

AsyncSessionLocal: async_sessionmaker[AsyncSession] = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    FastAPI dependency. Yields a session, commits on clean exit, rolls back on error,
    always closes. Route/service code should NOT call commit() itself unless it needs
    an intermediate checkpoint — this dependency owns the transaction boundary.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def dispose_engine() -> None:
    """Call on application shutdown (FastAPI lifespan) to close the connection pool cleanly."""
    await engine.dispose()
