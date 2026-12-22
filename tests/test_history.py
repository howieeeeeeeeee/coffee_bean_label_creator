from datetime import datetime, timezone

import mongomock
import pytest
from pymongo.errors import AutoReconnect

import history
from app import app


def timestamp(iso):
    return int(datetime.fromisoformat(iso).replace(tzinfo=timezone.utc).timestamp() * 1000)


@pytest.fixture
def store(monkeypatch):
    collection = mongomock.MongoClient().coffee_test.workspace
    monkeypatch.setitem(app.extensions, "studio", collection)
    clock = [timestamp("2026-12-31T16:00:00.123")]
    monkeypatch.setattr(history, "now_ms", lambda: clock[0])
    return app.test_client(), clock, collection


def test_pre_save_restore_points_and_conflict(store):
    client, clock, _ = store
    get = lambda: client.get("/api/workspace").json
    versions = lambda: client.get("/api/versions").json["versions"]
    assert versions() == []
    before = get()
    first = get()
    first["data"]["beans"][0]["cost"] = 620
    assert client.put("/api/workspace", json=first).status_code == 200
    assert versions() == [dict(revision=0, createdAt=clock[0], beans=8, labels=0, menus=1)]
    assert client.get("/api/versions?revision=0").json["data"] == before["data"]
    clock[0] += 599_999
    second = get()
    second["data"]["menus"][0]["items"].reverse()
    second["data"]["stock"]["top"] = 8.9
    assert client.put("/api/workspace", json=second).status_code == 200
    assert len(versions()) == 1
    clock[0] += 1
    assert client.put("/api/workspace", json=first).status_code == 409
    assert client.put("/api/workspace", json=dict(revision=2, data={})).status_code == 400
    assert len(versions()) == 1
    # Restoration uses the ordinary revision-checked save and keeps the history separate.
    assert client.put("/api/workspace", json=dict(revision=2, data=before["data"])).status_code == 200
    assert get() == dict(revision=3, data=before["data"])
    assert [v["revision"] for v in versions()] == [2, 0]
    assert client.get("/api/versions?revision=2").json["data"] == second["data"]
    assert client.get("/api/versions?before=2").json["versions"] == versions()[1:]


def test_two_calendar_months_and_lazy_pruning(store):
    client, clock, target = store
    assert history.expiry(timestamp("2023-12-31")) == timestamp("2024-02-29")
    assert history.expiry(timestamp("2026-07-01")) == timestamp("2026-09-01")
    versions = target.database.workspace_versions
    save = lambda: client.put("/api/workspace", json=client.get("/api/workspace").json)
    assert save().status_code == 200
    clock[0] = timestamp("2027-02-28T16:00:00.122")
    assert client.get("/api/versions?revision=0").status_code == 200
    clock[0] += 1
    assert client.get("/api/versions?revision=0").status_code == 404
    assert not client.get("/api/versions").json["versions"]
    assert save().status_code == 200
    assert versions.find_one({"_id": 0}) is None
    assert versions.find_one({"_id": 1})


def test_interrupted_write_and_retry(store, monkeypatch):
    client, _, target = store
    first = client.get("/api/workspace").json

    def fail(*args, **kwargs):
        raise AutoReconnect("interrupted")

    with monkeypatch.context() as patch:
        patch.setattr(target, "replace_one", fail)
        assert client.put("/api/workspace", json=first).status_code == 503
    assert client.get("/api/versions").json["versions"] == []
    assert client.get("/api/versions?revision=0").status_code == 404
    assert client.put("/api/workspace", json=first).status_code == 200
    assert len(client.get("/api/versions").json["versions"]) == 1


def test_paging_and_bad_cursors(store):
    client, clock, _ = store
    for _ in range(history.PAGE_SIZE + 1):
        response = client.put("/api/workspace", json=client.get("/api/workspace").json)
        assert response.status_code == 200
        clock[0] += history.INTERVAL
    page = client.get("/api/versions").json
    assert page["more"] and len(page["versions"]) == 20
    older = client.get("/api/versions?before=1").json
    assert not older["more"] and older["versions"][0]["revision"] == 0
    for query in ["revision=-1", "before=", "revision=1&before=2", "revision=9007199254740992"]:
        assert client.get("/api/versions?" + query).status_code == 400
