import json

import mongomock
import pytest
from pymongo.errors import OperationFailure

from app import app
from studio import initial_workspace


@pytest.fixture
def setup(monkeypatch, tmp_path):
    stores = {
        name: mongomock.MongoClient().coffee_bean_studio.workspace for name in ("online", "local")
    }
    monkeypatch.setitem(app.config, "MONGO_COLLECTION", stores.get)
    monkeypatch.setitem(app.config, "BACKUP_DIR", tmp_path)

    def post(action, data, revision=None, mode="online", origin="http://localhost"):
        return app.test_client().post(
            "/api/mongo-sync",
            json=dict(action=action, data=data, revision=revision, mode=mode),
            headers={"Origin": origin},
        )

    return post, stores


def test_preview_apply_preserve_destination_and_prevent_overwrites(setup, tmp_path):
    post, stores = setup
    original = initial_workspace()
    original["beans"].append(dict(original["beans"][0], id="destination-only"))
    stores["online"].insert_one(dict(_id="studio", revision=7, data=original))
    data = initial_workspace()
    data["beans"][0]["price"] = 655
    data["menus"][0]["customOrder"] = True
    data["menus"][0]["items"].reverse()
    data["beans"].append(dict(data["beans"][1], id="source-only"))
    preview = post("preview", data)
    assert preview.json["summary"]["beans"] == dict(new=1, updated=1, kept=1)
    assert not list(tmp_path.iterdir())
    assert stores["online"].find_one()["data"] == original
    history = stores["online"].database.workspace_versions
    assert history.count_documents({}) == 0
    assert post("apply", data, 6).status_code == 409
    response = post("apply", data, preview.json["revision"])
    assert response.status_code == 200
    assert json.loads((tmp_path / response.json["backup"]).read_text()) == original
    assert history.find_one({"_id": 7})["data"] == original
    new = stores["online"].find_one()
    assert new["revision"] == 8 and len(new["data"]["beans"]) == 10
    assert new["data"]["beans"][0]["price"] == 655
    assert new["data"]["menus"] == data["menus"]
    assert stores["local"].find_one() is None
    assert not post("preview", data).json["changed"]
    assert post("apply", data, 7).status_code == 409


def test_first_sync_and_invalid_requests(setup):
    post, stores = setup
    data = initial_workspace()
    assert post("apply", data, 0, origin="https://example.com").status_code == 403
    assert post("apply", data, 0, mode="roastlogger").status_code == 400
    assert post("apply", {}, 0).status_code == 400
    assert post("apply", data).status_code == 409
    assert post("preview", data).json["revision"] == 0
    assert stores["online"].find_one() is None
    assert post("apply", data, 0).json["backup"] is None
    assert stores["online"].find_one()["data"] == data


def test_atlas_permission_error(setup, monkeypatch):
    post, stores = setup

    def deny(*args, **kwargs):
        raise OperationFailure("user is not allowed to do action", 8000)

    monkeypatch.setattr(stores["online"], "find_one", deny)
    assert post("preview", initial_workspace()).json == dict(error="permission")
