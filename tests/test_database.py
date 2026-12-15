from pathlib import Path

import pytest


@pytest.fixture
async def database(tmp_path: Path) -> object:
    from main import Database

    db = Database(str(tmp_path / "users.db"))
    await db.connect()
    await db.init_db()
    yield db
    await db.close()


async def test_add_and_fetch_user(database: object) -> None:
    assert await database.add_user(900001)
    user = await database.get_user_by_telegram_id(900001)
    assert user is not None
    assert user["telegram_id"] == 900001
    assert user["language"]


async def test_add_user_is_idempotent(database: object) -> None:
    assert await database.add_user(900002)
    assert await database.add_user(900002)
    users = await database.get_all_users()
    assert sum(1 for user in users if user["telegram_id"] == 900002) == 1


async def test_update_user(database: object) -> None:
    assert await database.add_user(900003)
    user = await database.get_user_by_telegram_id(900003)
    assert user is not None
    assert await database.update_user(user["user_id"], language="en")
    updated = await database.get_user_by_telegram_id(900003)
    assert updated is not None
    assert updated["language"] == "en"
