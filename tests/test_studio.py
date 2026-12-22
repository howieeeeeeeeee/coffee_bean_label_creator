from copy import deepcopy
from io import BytesIO

import mongomock
from PIL import Image, ImageOps
from pypdf import PdfReader
import pytest

from app import app, collection
from artwork import country, menu_sections, render_label, render_menu
from studio import DEFAULT_STOCK, initial_workspace


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setitem(app.extensions, "studio", mongomock.MongoClient().studio.workspace)
    monkeypatch.setitem(app.config, "TESTING", True)
    return app.test_client()


def test_local_only(monkeypatch):
    monkeypatch.delitem(app.extensions, "studio", raising=False)
    monkeypatch.setitem(app.config, "MODE", "local")
    monkeypatch.setitem(app.config, "DB_NAME", "coffee_bean_studio")
    monkeypatch.setenv("MONGO_URI_LOCAL", "mongodb://localhost:27017/roastlogger")
    monkeypatch.setenv("MONGO_URI", "must-not-be-used")
    monkeypatch.setattr("app.MongoClient", mongomock.MongoClient)
    assert collection().database.name == "coffee_bean_studio"


def test_no_implicit_database_fallback(monkeypatch):
    monkeypatch.delitem(app.extensions, "studio", raising=False)
    monkeypatch.setitem(app.config, "MODE", "online")
    monkeypatch.delenv("MONGO_URI", raising=False)
    assert app.test_client().get("/api/workspace").status_code == 400
    monkeypatch.setitem(app.config, "DB_NAME", "roastlogger")
    monkeypatch.setitem(app.config, "MODE", "local")
    assert app.test_client().get("/api/workspace").status_code == 400


def test_snapshot_backup_and_concurrent_edit(client):
    url = "/api/workspace"
    first = client.get(url).json
    assert first["revision"] == 0
    data = first["data"]
    assert len(data["beans"]) == 8
    assert data["menus"][0]["month"] == "2026-11"
    assert [b["cost"] for b in data["beans"]] == [None] * 8
    orig = deepcopy(data["beans"][0])
    assert (orig["price"], orig["drip"]) == (560, 480)
    label = dict(bean=orig, date="2026-11-03", id="batch", saved="2026-11-04")
    data["labels"].append(label)
    data["stock"]["top"] = 8.9
    data["beans"][0].update(price=870, drip=630, flavor="白花", cost=678.99)
    assert client.put(url, json=first).status_code == 200
    assert client.put(url, json=first).status_code == 409
    next_edit = client.get(url).json
    assert next_edit["data"] == data
    assert next_edit["data"]["menus"][0]["items"][0]["price"] == 560
    assert next_edit["data"]["labels"][0]["bean"] == orig
    assert client.get(url + "?revision=1").status_code == 204
    assert client.put(url, json=next_edit).status_code == 200
    assert client.put(url, json=next_edit).status_code == 409


@pytest.mark.parametrize(
    "bad",
    [
        {"price": -1},
        {"cost": "10"},
        {"origin": "../foo"},
        {"name": ""},
        {"drip": True},
        {"id": "<script>"},
    ],
)
def test_invalid_backup_cannot_replace_data(client, bad):
    request = client.get("/api/workspace").json
    request["data"]["beans"][0].update(bad)
    assert client.put("/api/workspace", json=request).status_code == 400
    assert client.get("/api/workspace").json["revision"] == 0


def test_sticker_png_and_compatibility(client):
    bean = initial_workspace()["beans"][0]
    payload = {"bean": bean, "date": "2026-11-01"}
    for rotate, size in [(0, (778, 1194)), (1, (1194, 778))]:
        response = client.post(f"/api/label.png?rotate={rotate}", json=payload)
        assert response.status_code == 200
        image = Image.open(BytesIO(response.data))
        assert image.size == size
        assert sorted(px / dpi * 25.4 for px, dpi in zip(size, image.info["dpi"])) == pytest.approx(
            [23.8, 36.8], abs=0.002
        )
    assert country("衣索比亞").size != country("肯亞").size
    legacy = client.post(
        "/generate", data=dict(origin="印尼", bean_name="曼特寧", action="download_rotated")
    )
    assert Image.open(BytesIO(legacy.data)).size == (1194, 778)
    assert client.post("/generate", data=dict(origin="../../path", bean_name="test")).status_code == 400


def test_blank_roast_date_reserves_ten_mm_for_handwriting():
    bean = initial_workspace()["beans"][0]
    item = dict(bean=bean, date="")
    plain = render_label(item)
    rotated = render_label(item, rotated=True)
    for image, axis in ((plain, 1), (rotated, 0)):
        end = ImageOps.invert(image).getbbox()[axis + 2]
        gap_mm = (image.size[axis] - end) * 36.8 / image.size[axis]
        assert 10 <= gap_mm < 10.1
    dated = render_label(dict(item, date="2026-12-22"))
    heading = plain.crop((0, 799, 778, 879))
    assert dated.crop((0, 960, 778, 1040)).tobytes() == heading.tobytes()
    for line in (heading, dated.crop((0, 1040, 778, 1194))):
        assert line.convert("L").histogram()[0] > 1000
        left, _, right, _ = ImageOps.invert(line).getbbox()
        assert (left + right) / 2 == pytest.approx(389, abs=4)


def test_private_cost_never_rendered():
    menu = initial_workspace()["menus"][0]
    first = menu["items"][0]
    item = {"bean": first, "date": ""}
    poster = render_menu(menu).tobytes()
    sticker = render_label(item).tobytes()
    first["cost"] = 1234.99
    assert poster == render_menu(menu).tobytes()
    assert sticker == render_label(item).tobytes()
    first["price"] = 750
    assert poster != render_menu(menu).tobytes()


def test_menu_counts_and_month(client):
    menu = initial_workspace()["menus"][0]
    for count in (1, 8, 10, 11):
        items = [dict(menu["items"][i % 8], id=str(i)) for i in range(count)]
        res = client.post("/api/menu.png", json=dict(items=items, month="2027-01"))
        if count > 10:
            assert res.status_code == 400
        else:
            assert Image.open(BytesIO(res.data)).size == (1920, 3414)
    assert client.post("/api/menu.png", json=dict(menu, month="2026-13")).status_code == 400


def test_empty_month_survives_reload_but_cannot_export(client):
    state = client.get("/api/workspace").json
    month = {"month": "2026-12", "items": []}
    state["data"]["menus"].insert(0, month)
    assert client.put("/api/workspace", json=state).status_code == 200
    assert client.get("/api/workspace").json["data"]["menus"][0] == month
    assert client.post("/api/menu.png", json=month).status_code == 400


def test_custom_menu_order_is_month_specific_and_survives_backup(client):
    url = "/api/workspace"
    initial = client.get(url).json
    original = initial["data"]["menus"][0]
    rows = original["items"]
    mixed = [rows[0], rows[6], rows[1], rows[7]]
    month = dict(items=mixed, month="2026-12", customOrder=True)
    initial["data"]["menus"].append(month)
    assert client.put(url, json=initial).status_code == 200
    assert client.get(url).json["data"]["menus"] == [original, month]
    assert menu_sections(month) == [(None, mixed)]
    assert [name for name, _ in menu_sections(dict(month, customOrder=False))] == [
        "非洲", "中南美洲", "亞洲"
    ]
    reversed_regions = dict(month, items=[rows[7], rows[6], rows[1], rows[0]])
    grouped = menu_sections(reversed_regions)
    assert [name for name, _ in grouped] == ["亞洲", "中南美洲", "非洲"]
    assert grouped[-1][1] == [rows[1], rows[0]]
    assert client.post("/api/menu.png", json=month).status_code == 200
    assert client.post("/api/menu.png", json=dict(month, customOrder="yes")).status_code == 400


def test_l2437_layout_and_exact_page_break(client):
    data = initial_workspace()
    job = dict(
        stock=DEFAULT_STOCK,
        items=[dict(bean=data["beans"][i], date="", qty=q) for i, q in enumerate([20, 15, 25])],
    )
    pdf = PdfReader(BytesIO(client.post("/api/sheet.pdf", json=job).data))
    assert len(pdf.pages) == 2
    assert pdf.trailer["/Root"]["/ViewerPreferences"]["/PrintScaling"] == "/None"
    for page, count in zip(pdf.pages, [55, 5]):
        assert float(page.mediabox.width) * 25.4 / 72 == pytest.approx(210, abs=0.001)
        assert float(page.mediabox.height) * 25.4 / 72 == pytest.approx(297, abs=0.001)
        ops = page.get_contents().operations
        positions = [
            (float(args[4]) * 25.4 / 72, 297 - float(args[5]) * 25.4 / 72)
            for args, op in ops
            if op == b"cm" and args[4] != 0
        ]
        labels = [str(args[0]) for args, op in ops if op == b"Do"]
        assert len(positions) == len(labels) == count
        for name in set(labels):
            box = page["/Resources"]["/XObject"][name]["/BBox"]
            assert [float(v) * 25.4 / 72 for v in box] == pytest.approx([0, 0, 36.8, 23.8], abs=0.002)
        for i, (x, y) in enumerate(positions):
            assert x == pytest.approx(8 + i % 5 * 39.3, abs=0.002)
            assert y == pytest.approx(10.3 + 23.8 + i // 5 * 25.4, abs=0.002)
        if count == 55:
            assert len(set(labels)) == 3
            assert [labels.count(name) for name in dict.fromkeys(labels)] == [20, 15, 20]
    for key, value in [("top", 20), ("left", -1), ("type", "bad"), ("gapX", 30), ("gapY", -1)]:
        bad = dict(job, stock=dict(job["stock"], **{key: value}))
        assert client.post("/api/sheet.pdf", json=bad).status_code == 400
    job["items"][0]["qty"] = 0
    assert client.post("/api/sheet.pdf", json=job).status_code == 400


@pytest.mark.parametrize("top,bottom", [(10.3, 8.9), (9.6, 9.6), (8.9, 10.3)])
def test_calibration_uses_the_same_55_positions_and_has_a_100mm_reference(client, top, bottom):
    job = dict(stock=dict(DEFAULT_STOCK, top=top), calibration=True)
    response = client.post("/api/sheet.pdf", json=job)
    assert response.status_code == 200
    pdf = PdfReader(BytesIO(response.data))
    assert len(pdf.pages) == 1
    assert pdf.trailer["/Root"]["/ViewerPreferences"]["/PrintScaling"] == "/None"
    ops = pdf.pages[0].get_contents().operations
    frames = [args for args, op in ops if op == b"re"]
    assert len(frames) == 55
    for i, frame in enumerate(frames):
        x, y, w, h = (float(v) * 25.4 / 72 for v in frame)
        assert (w, h) == pytest.approx((36.8, 23.8), abs=0.002)
        assert x == pytest.approx(8 + (i % 5) * (36.8 + 2.5), abs=0.002)
        assert 297 - y - h == pytest.approx(top + (i // 5) * (23.8 + 1.6), abs=0.002)
    assert y == pytest.approx(bottom, abs=0.002)
    lines = [
        (args, end) for (args, op), (end, op2) in zip(ops, ops[1:]) if op == b"m" and op2 == b"l"
    ]
    assert max(float(b[0] - a[0]) * 25.4 / 72 for a, b in lines) == pytest.approx(100, abs=0.002)
    assert client.get("/api/workspace").json["revision"] == 0
    job["stock"]["top"] = 24
    assert client.post("/api/sheet.pdf", json=job).status_code == 400


def test_only_stock_settings_survive_an_export_or_import(client):
    url = "/api/workspace"
    first = client.get(url).json
    data = first["data"]
    data["stock"].update(top=8.9, left=7.8)
    job = dict(stock=data["stock"], items=[dict(bean=data["beans"][0], date="", qty=55)])
    data["sheets"] = [job]
    data["stock"]["items"] = job["items"]
    assert client.put(url, json=first).status_code == 200
    stored = client.get(url).json
    assert "sheets" not in stored["data"]
    assert stored["data"]["stock"] == dict(DEFAULT_STOCK, top=8.9, left=7.8)
    result = client.post("/api/sheet.pdf", json=job)
    assert result.status_code == 200
    pdf = PdfReader(BytesIO(result.data))
    assert len(pdf.pages) == 1
    offsets = [
        args for args, op in pdf.pages[0].get_contents().operations if op == b"cm" and args[4] != 0
    ]
    assert 297 - float(offsets[0][5]) * 25.4 / 72 - 23.8 == pytest.approx(8.9, abs=0.002)
    assert client.get(url).json == stored
