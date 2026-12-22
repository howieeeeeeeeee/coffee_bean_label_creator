import io
import json
import os
import re
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request, send_file
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from history import read_versions, save_workspace
from mongo_sync import sync
from artwork import render_label, render_menu, render_sheet
from studio import (
    ORIGINS,
    DEFAULT_STOCK,
    L2437,
    REGIONS,
    Invalid,
    bean,
    check,
    initial_workspace,
    label,
    menu,
    obj,
    sheet,
    workspace,
)

load_dotenv(Path(__file__).with_name(".env"))
app = Flask(__name__)
app.config.update(
    MAX_CONTENT_LENGTH=10 * 1024 * 1024,
    MODE=os.getenv("DEFAULT_DB", "local"),
    DB_NAME=os.getenv("COFFEE_DB_NAME", "coffee_bean_studio"),
)


def collection(mode=None):
    mode = mode or app.config["MODE"]
    key = "studio" if mode == app.config["MODE"] else "studio-" + mode
    if key not in app.extensions:
        name = app.config["DB_NAME"]
        if mode not in ("local", "online") or not re.fullmatch(r"coffee_[A-Za-z0-9_-]{1,50}", name):
            raise Invalid("configuration")
        uri = (
            os.getenv("MONGO_URI_LOCAL", "mongodb://127.0.0.1:27017/")
            if mode == "local"
            else os.getenv("MONGO_URI")
        )
        if not uri:
            raise Invalid("configuration")
        # Never inherit the database named in a copied URI, or fail over to another server.
        client = MongoClient(
            uri, serverSelectionTimeoutMS=4000, connectTimeoutMS=4000, socketTimeoutMS=10000
        )
        app.extensions[key] = client[name]["workspace"]
    return app.extensions[key]


app.config.update(
    SITE_ORIGIN=os.getenv("BEAN_SITE_ORIGIN", "").rstrip("/"),
    BACKUP_DIR=Path(__file__).parent / "db_backup",
    MONGO_COLLECTION=collection,
)
app.register_blueprint(sync)


@app.errorhandler(Invalid)
def invalid(error):
    return jsonify(error=str(error)), 400


@app.errorhandler(PyMongoError)
def unavailable(_error):
    return jsonify(error="database"), 503


@app.after_request
def headers(response):
    if not request.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.get("/")
def index():
    return render_template(
        "index.html",
        config_data=dict(
            origins=ORIGINS,
            regions=REGIONS,
            stock=DEFAULT_STOCK,
            dimensions=L2437,
            mode=app.config["MODE"],
            database=app.config["DB_NAME"],
        ),
    )


@app.get("/api/workspace")
def read():
    document = collection().find_one({"_id": "studio"}, {"_id": 0})
    if not document:
        document = dict(revision=0, data=initial_workspace())
    if request.args.get("revision") == str(document["revision"]):
        return "", 204
    document["data"] = workspace(document["data"])
    return jsonify(document)


@app.put("/api/workspace")
def save():
    # One Mongo document keeps a profile change and its edited month atomic, even
    # on standalone MongoDB. A stale browser cannot replace a newer revision.
    body = obj(request.get_json())
    revision = body.get("revision")
    check(type(revision) is int and 0 <= revision < 2**53)
    data = workspace(body.get("data"))
    check(len(json.dumps(data, ensure_ascii=False).encode()) < 9 * 1024 * 1024, "size")
    if not save_workspace(collection(), revision, data):
        return jsonify(error="conflict"), 409
    return jsonify(revision=revision + 1, data=data)


@app.get("/api/versions")
def versions():
    params = {}
    for key in ("before", "revision"):
        if key in request.args:
            value = request.args[key]
            check(re.fullmatch(r"[0-9]{1,16}", value) and int(value) < 2**53)
            params[key] = int(value)
    check(len(params) <= 1)
    result = read_versions(collection(), **params)
    if result is None:
        return jsonify(error="expired"), 404
    return jsonify(result)


def png(image, filename, preview=False, sticker=False):
    buf = io.BytesIO()
    if preview:
        image.thumbnail((720, 1280))
    options = {}
    if sticker and not preview:
        # 鶴屋 L2437, portrait PNG or the same sticker turned on its side.
        dims = (23.8, 36.8) if image.height > image.width else (36.8, 23.8)
        options["dpi"] = tuple(px * 25.4 / size for px, size in zip(image.size, dims))
    image.save(buf, "PNG", compress_level=2, **options)
    buf.seek(0)
    return send_file(
        buf, mimetype="image/png", as_attachment=not preview, download_name=f"{filename}.png"
    )


@app.post("/generate")
def generate():
    # Retain the original form endpoint, including rotated downloads.
    form = request.form
    b = bean(
        dict(
            origin=form.get("origin"),
            name=form.get("bean_name"),
            english=form.get("bean_english_name", ""),
            process=form.get("processing", ""),
            roast=form.get("roast_level", ""),
            flavor=form.get("flavor", ""),
        ),
        legacy=True,
    )
    action = request.values.get("action", "download")
    date = form.get("roasting_date", "")
    check(len(date) <= 30 and date.isprintable())
    return png(
        render_label(dict(bean=b, date=date), action == "download_rotated"),
        b["name"],
        preview=action == "preview",
        sticker=True,
    )


@app.post("/api/label.png")
def label_png():
    item = label(request.get_json())
    return png(
        render_label(item, request.args.get("rotate") == "1"),
        item["bean"]["name"],
        preview=request.args.get("preview") == "1",
        sticker=True,
    )


@app.post("/api/menu.png")
def menu_png():
    item = menu(request.get_json())
    return png(render_menu(item), item["month"], preview=request.args.get("preview") == "1")


@app.post("/api/sheet.pdf")
def sheet_pdf():
    job = sheet(request.get_json())
    return send_file(
        render_sheet(job),
        mimetype="application/pdf",
        as_attachment=True,
        download_name="L2437-calibration.pdf" if job.get("calibration") else "coffee-A4.pdf",
    )


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5001)
