"""One-way, operator-confirmed import from the private Site into MongoDB."""

from datetime import datetime, timezone
import json
from pathlib import Path

from flask import Blueprint, current_app, jsonify, render_template, request
from pymongo.errors import DuplicateKeyError, OperationFailure, PyMongoError

from studio import check, obj, workspace

sync = Blueprint("mongo_sync", __name__)


def merge(current, incoming):
    """Update matching records and retain destination-only records."""
    merged = {"version": 1, "stock": incoming["stock"]}
    summary = {"stock": current.get("stock") != incoming["stock"]}
    for name, key in (("beans", "id"), ("labels", "id"), ("menus", "month")):
        existing = {row[key]: row for row in current[name]}
        source = {row[key]: row for row in incoming[name]}
        kept = [row for k, row in existing.items() if k not in source]
        merged[name] = list(source.values()) + kept
        summary[name] = {
            "new": len(source.keys() - existing.keys()),
            "updated": sum(existing[k] != source[k] for k in source.keys() & existing.keys()),
            "kept": len(kept),
        }
    return workspace(merged), summary


@sync.before_request
def loopback_only():
    if request.remote_addr not in ("127.0.0.1", "::1") or request.host.split(":")[0] not in (
        "127.0.0.1",
        "localhost",
    ):
        return jsonify(error="forbidden"), 403
    if request.method == "POST" and (
        request.headers.get("Origin") != request.host_url.rstrip("/") or not request.is_json
    ):
        return jsonify(error="forbidden"), 403


@sync.get("/mongo-sync")
def page():
    return render_template(
        "mongo-sync.html",
        database=current_app.config["DB_NAME"],
        site=current_app.config["SITE_ORIGIN"],
    )


def backup(data, mode):
    folder = Path(current_app.config["BACKUP_DIR"])
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    filename = folder / f"before-sync-{mode}-{stamp}.json"
    with filename.open("x", encoding="utf-8") as out:
        filename.chmod(0o600)
        json.dump(data, out, ensure_ascii=False, indent=2)
    return filename.name


@sync.post("/api/mongo-sync")
def transfer():
    body = obj(request.get_json())
    mode = body.get("mode")
    check(mode in ("local", "online"))
    action = body.get("action")
    check(action in ("preview", "apply"))
    source = workspace(body.get("data"))
    try:
        target = current_app.config["MONGO_COLLECTION"](mode)
        doc = target.find_one({"_id": "studio"})
        revision = doc["revision"] if doc else 0
        old = workspace(doc["data"]) if doc else dict(beans=[], labels=[], menus=[])
        data, summary = merge(old, source)
        check(len(json.dumps(data, ensure_ascii=False).encode()) < 9 * 1024 * 1024, "size")
        changed = summary["stock"] or any(
            summary[k]["new"] or summary[k]["updated"] for k in ("beans", "labels", "menus")
        )
        if action == "preview":
            return jsonify(revision=revision, summary=summary, changed=bool(changed))
        if type(body.get("revision")) is not int or body["revision"] != revision:
            return jsonify(error="conflict"), 409
        if not changed:
            return jsonify(revision=revision, backup=None)
        saved = backup(old, mode) if doc else None
        result = target.replace_one(
            {"_id": "studio", "revision": revision},
            {"_id": "studio", "revision": revision + 1, "data": data},
            upsert=not doc,
        )
        if not result.matched_count and not result.upserted_id:
            return jsonify(error="conflict"), 409
        return jsonify(revision=revision + 1, backup=saved)
    except DuplicateKeyError:
        return jsonify(error="conflict"), 409
    except OperationFailure as error:
        if (
            error.code == 13
            or "not allowed" in str(error).lower()
            or "not authorized" in str(error).lower()
        ):
            return jsonify(error="permission"), 403
        return jsonify(error="database"), 503
    except PyMongoError:
        return jsonify(error="database"), 503
    except OSError:
        return jsonify(error="backup"), 500
