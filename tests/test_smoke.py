import json
from pathlib import Path

SNAPSHOT = Path(__file__).resolve().parent / "snapshots" / "api_surface.json"

CORE_SINGLETONS = (
    "bot",
    "dp",
    "router",
    "storage",
    "db",
    "json_db",
    "panel",
    "security",
    "tech_work_service",
    "co_owners_registry",
    "tariff_catalog",
    "logger",
)


def test_core_singletons(app: object) -> None:
    for name in CORE_SINGLETONS:
        assert hasattr(app, name), name
        assert getattr(app, name) is not None, name


def test_api_surface_matches_snapshot(api: object) -> None:
    expected = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    routes = []
    for route in api.app.routes:
        routes.append(
            {
                "path": getattr(route, "path", None),
                "name": getattr(route, "name", None),
                "methods": sorted(getattr(route, "methods", []) or []),
                "type": type(route).__name__,
            }
        )
    routes.sort(key=lambda item: (item["path"] or "", item["type"], item["name"] or ""))
    assert routes == expected["routes"]


def test_aiogram_handlers_match_snapshot(app: object) -> None:
    expected = json.loads(SNAPSHOT.read_text(encoding="utf-8"))["handlers"]
    actual = {}
    for name in expected:
        observer = getattr(app.router, name, None)
        assert observer is not None, name
        actual[name] = len(observer.handlers)
    assert actual == expected


def test_health_endpoint(client: object) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["code"] == "ok"
    assert payload["status"] == "ok"
    assert payload["version"]
