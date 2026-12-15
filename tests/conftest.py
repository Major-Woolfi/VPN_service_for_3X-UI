import os
import shutil
import sys
import uuid
from pathlib import Path

import pytest

BOT_DIR = Path(__file__).resolve().parents[1] / "bot"
SESSION_DATA = BOT_DIR / "data" / f"_pytest_{uuid.uuid4().hex[:8]}"
SESSION_DATA.mkdir(parents=True, exist_ok=True)


def _isolate_environment() -> None:
    for name in ("BOT_API_KEY", "BOT_ADMIN_KEY", "SESSION_SECRET", "JWT_SECRET_KEY"):
        os.environ[name] = uuid.uuid4().hex + uuid.uuid4().hex
    os.environ["BOT_TOKEN"] = "123456789:AAHtest_token_1234567890"
    os.environ["VPN_NAME"] = "TestVPN"
    os.environ["ADMIN_USER_IDS"] = "1"
    os.environ["SUB_PANEL_BASE"] = "https://sub.example.com"
    os.environ["PANEL_BASE"] = "https://panel.example.com"
    os.environ["DATA_DIR"] = str(SESSION_DATA)
    os.environ["DATA_FILE"] = str(SESSION_DATA / "users.db")
    os.environ["DATA_AWAIT"] = str(SESSION_DATA / "await.json")
    os.environ["TARIFFS_PATH"] = str(SESSION_DATA / "tarifs.json")
    os.environ["TARIFFS_NEW_PATH"] = str(SESSION_DATA / "tarifs_new.json")
    os.environ["SERVERS_PATH"] = str(SESSION_DATA / "servers.json")
    os.environ["CO_OWNERS_PATH"] = str(SESSION_DATA / "co_owners.json")
    os.environ["PARTNER_OPS_FILE"] = str(SESSION_DATA / "partner_ops.json")
    os.environ["PLATEGA_QR_SETTINGS_PATH"] = str(SESSION_DATA / "qr_settings.json")
    os.environ["PLATEGA_QR_ASSETS_DIR"] = str(SESSION_DATA / "qr-assets")


_isolate_environment()

if str(BOT_DIR) not in sys.path:
    sys.path.insert(0, str(BOT_DIR))

import main as bot_main  # noqa: E402


@pytest.fixture(scope="session")
def app() -> object:
    return bot_main


@pytest.fixture(scope="session")
def api() -> object:
    return bot_main.BOT_FastAPI()


@pytest.fixture(scope="session")
def client(api: object) -> object:
    from fastapi.testclient import TestClient

    return TestClient(api.app)


def pytest_sessionfinish() -> None:
    shutil.rmtree(SESSION_DATA, ignore_errors=True)
