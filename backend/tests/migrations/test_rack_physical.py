"""Startup adds physical geometry to an existing SQLite rack database."""

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

import app.db.database as database
from app.db.models import Design, Rack, RackDevice

pytestmark = pytest.mark.asyncio


async def test_adds_nullable_physical_columns_and_keeps_legacy_mounts(tmp_path, monkeypatch):
    db_path = tmp_path / "legacy.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_path}")
    session_factory = async_sessionmaker(engine)
    monkeypatch.setattr(database.settings, "sqlite_path", str(db_path))
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setattr(database, "AsyncSessionLocal", session_factory)

    try:
        async with engine.begin() as conn:
            await conn.run_sync(database.Base.metadata.create_all)
            await conn.execute(
                Design.__table__.insert().values(id="design", name="Legacy", design_type="rack")
            )
            await conn.execute(
                Rack.__table__.insert().values(id="rack", design_id="design", name="Rack", u_height=12)
            )
            await conn.execute(
                RackDevice.__table__.insert().values(
                    id="mount", design_id="design", rack_id="rack", label="Switch", u_start=10
                )
            )
            await conn.exec_driver_sql("ALTER TABLE rack_devices DROP COLUMN physical")
            await conn.exec_driver_sql("ALTER TABLE racks DROP COLUMN physical")

        await database.init_db()
        await database.init_db()

        async with session_factory() as session:
            rack = await session.get(Rack, "rack")
            mount = await session.get(RackDevice, "mount")
            assert rack is not None and mount is not None
            assert (rack.u_height, rack.physical) == (12, None)
            assert (mount.u_start, mount.physical) == (10, None)
    finally:
        await engine.dispose()
