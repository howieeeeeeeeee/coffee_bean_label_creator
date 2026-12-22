"""Shared recovery points for every writer to a standalone MongoDB workspace."""

from calendar import monthrange
from datetime import datetime, timezone
from time import time_ns

from pymongo.errors import DuplicateKeyError

from studio import initial_workspace

INTERVAL = 10 * 60 * 1000
PAGE_SIZE = 20


def now_ms():
    return time_ns() // 1_000_000


def expiry(timestamp):
    start = datetime.fromtimestamp(timestamp / 1000, timezone.utc)
    year, month = divmod(start.month + 1, 12)
    year += start.year
    month += 1
    day = min(start.day, monthrange(year, month)[1])
    end = start.replace(year=year, month=month, day=day)
    return timestamp + (end - start).days * 86_400_000


def save_workspace(target, revision, data):
    versions = target.database["workspace_versions"]
    now = now_ms()
    latest = versions.find_one({"_id": {"$lt": revision}}, {"createdAt": 1}, sort=[("_id", -1)])
    if latest is None or now - latest["createdAt"] >= INTERVAL:
        current = target.find_one({"_id": "studio"})
        if (current["revision"] if current else 0) != revision:
            return False
        prior = current["data"] if current else initial_workspace()
        if latest is None:
            versions.create_index("expiresAt")
        # Prune only when a checkpoint is due. Reads exclude expired rows immediately.
        versions.delete_many({"expiresAt": {"$lte": now}})
        # Write before replacing the live document. Concurrent writers see the same
        # preimage and share its unique revision. Readers only see it after the CAS
        # advances, so an interrupted write cannot expose a phantom version.
        try:
            versions.insert_one(dict(
                _id=revision, createdAt=now, expiresAt=expiry(now), data=prior,
                beans=len(prior["beans"]), labels=len(prior["labels"]), menus=len(prior["menus"]),
            ))
        except DuplicateKeyError:
            pass
    try:
        result = target.replace_one(
            {"_id": "studio", "revision": revision},
            {"_id": "studio", "revision": revision + 1, "data": data},
            upsert=revision == 0,
        )
    except DuplicateKeyError:
        return False
    return bool(result.matched_count or result.upserted_id)


def read_versions(target, revision=None, before=None):
    current = target.find_one({"_id": "studio"}, {"revision": 1})
    head = current["revision"] if current else 0
    versions = target.database["workspace_versions"]
    active = {"expiresAt": {"$gt": now_ms()}}
    if revision is not None:
        if revision >= head:
            return None
        row = versions.find_one({"_id": revision, **active})
        if not row:
            return None
        return dict(revision=revision, createdAt=row["createdAt"], data=row["data"])
    limit = head if before is None else min(head, before)
    rows = list(versions.find(
        {"_id": {"$lt": limit}, **active}, {"data": 0, "expiresAt": 0}
    ).sort("_id", -1).limit(PAGE_SIZE + 1))
    for row in rows:
        row["revision"] = row.pop("_id")
    return dict(versions=rows[:PAGE_SIZE], more=len(rows) > PAGE_SIZE)
