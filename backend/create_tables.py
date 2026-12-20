"""
create_tables.py
One-time setup: creates every table defined in models.py in your Supabase Postgres database.
Safe to re-run — existing tables are left alone (create_all skips tables that already exist).

Run BEFORE seed_data.py:
    python create_tables.py
    python seed_data.py
"""

import asyncio

from dotenv import load_dotenv

load_dotenv()  # must run before `db` is imported, because db.py reads DATABASE_URL on import

from db import Base, dispose_engine, engine  # noqa: E402
import models  # noqa: E402,F401  (importing registers all tables on Base.metadata)


async def main() -> None:
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        print("Tables ready:", ", ".join(sorted(Base.metadata.tables)))
    finally:
        await dispose_engine()


if __name__ == "__main__":
    asyncio.run(main())
