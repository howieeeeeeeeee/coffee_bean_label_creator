"""Schemas shared by the editor, backup importer and print endpoints."""

from datetime import date
from math import isfinite
import re

ORIGINS = {
    "衣索比亞": ("Ethiopia", "非洲"),
    "肯亞": ("Kenya", "非洲"),
    "哥倫比亞": ("Colombia", "中南美洲"),
    "哥斯大黎加": ("Costa Rica", "中南美洲"),
    "巴拿馬": ("Panama", "中南美洲"),
    "薩爾瓦多": ("El Salvador", "中南美洲"),
    "印尼": ("Indonesia", "亞洲"),
}
REGIONS = {"非洲": "Africa", "中南美洲": "Latin America", "亞洲": "Asia"}
# 鶴屋 No. 50. The Word page setup and Illustrator cut paths agree on 10.3 mm.
L2437 = dict(cols=5, rows=11, width=36.8, height=23.8)
DEFAULT_STOCK = dict(type="L2437", left=8, top=10.3, gapX=2.5, gapY=1.6)


class Invalid(ValueError):
    pass


def check(condition, reason="invalid"):
    if not condition:
        raise Invalid(reason)


def obj(value):
    check(isinstance(value, dict))
    return value


def field(data, key, size=50, required=False):
    value = obj(data).get(key, "")
    check(isinstance(value, str) and len(value) <= size and value.isprintable())
    check(not required or value.strip())
    return value.strip()


def identifier(data):
    value = field(data, "id")
    check(re.fullmatch(r"[A-Za-z0-9_-]{1,50}", value))
    return value


def bean(data, *, legacy=False):
    origin = field(data, "origin")
    check(origin in ORIGINS)
    result = dict(
        origin=origin,
        name=field(data, "name", 36, True),
        english=field(data, "english", 65),
        process=field(data, "process", 25),
        roast=field(data, "roast", 18),
        flavor=field(data, "flavor", 80),
    )
    if not legacy:
        result["id"] = identifier(data)
        cost = data.get("cost")
        check(cost is None or type(cost) in (float, int) and 0 <= cost <= 999999)
        result["cost"] = cost
        for name in ("price", "drip"):
            value = data.get(name)
            check(value is None or type(value) is int and 0 <= value <= 99999)
            result[name] = value
    return result


def collection(data, key, parse, limit=5000, minimum=0):
    values = obj(data).get(key)
    check(isinstance(values, list) and minimum <= len(values) <= limit)
    return [parse(value) for value in values]


def distinct(items, key):
    check(len(set(item[key] for item in items)) == len(items))
    return items


def label(data):
    result = dict(bean=bean(obj(data).get("bean")), date=field(data, "date", 10))
    if result["date"]:
        try:
            check(date.fromisoformat(result["date"]).isoformat() == result["date"])
        except ValueError:
            raise Invalid("invalid") from None
    return result


def menu_item(data):
    check(type(obj(data).get("new")) is bool)
    return {**bean(data), "new": data["new"]}


def menu(data, *, allow_empty=False):
    month = field(data, "month")
    check(re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month))
    items = distinct(collection(data, "items", menu_item, 10, 0 if allow_empty else 1), "id")
    check(type(data.get("customOrder", False)) is bool)
    if data.get("customOrder"):
        return dict(month=month, items=items, customOrder=True)
    return dict(month=month, items=items)


def stock(data):
    check(obj(data).get("type") == "L2437", "layout")
    result = {"type": "L2437"}
    for key in ("left", "top", "gapX", "gapY"):
        value = data.get(key)
        check(type(value) in (int, float) and 0 <= value <= 297 and isfinite(value), "layout")
        result[key] = value
    for count, size, start, gap, maximum in (
        ("cols", "width", "left", "gapX", 210),
        ("rows", "height", "top", "gapY", 297),
    ):
        n = L2437[count]
        check(result[start] + n * L2437[size] + (n - 1) * result[gap] <= maximum + 0.00001, "layout")
    return result


def batch_item(data):
    count = obj(data).get("qty")
    check(type(count) is int and 1 <= count <= 1000, "quantity")
    return {**label(data), "qty": count}


def sheet(data):
    layout = {**L2437, **stock(obj(data).get("stock"))}
    if data.get("calibration") is True:
        return dict(layout=layout, calibration=True, items=[])
    items = collection(data, "items", batch_item, 60, 1)
    total = sum(item["qty"] for item in items)
    check(total <= 1000, "quantity")
    return dict(layout=layout, items=items)


def saved(parse):
    def record(data):
        return dict(id=identifier(data), saved=field(data, "saved", 32, True), **parse(data))

    return record


def workspace(data):
    check(obj(data).get("version") == 1)
    return dict(
        version=1,
        beans=distinct(collection(data, "beans", bean), "id"),
        menus=distinct(collection(data, "menus", lambda m: menu(m, allow_empty=True), 1200), "month"),
        labels=distinct(collection(data, "labels", saved(label)), "id"),
        stock=stock(data.get("stock", DEFAULT_STOCK)),
    )


def initial_workspace():
    """The supplied November 2026 price list. Keep stable IDs for the initial menu."""
    records = [
        ("ethiopia-mary", "衣索比亞", "瑪莉藝伎", "甜美日曬", "淺焙", "水果軟糖 佛手柑 蜜香", 560, 480),
        ("ethiopia-white", "衣索比亞", "白芳橙露藝伎", "水洗", "淺中焙", "荔枝 白桃 野薑花", 650, 560),
        ("ethiopia-queen", "衣索比亞", "極品花后", "日曬", "淺焙", "白茉莉 桃子 紅糖", 520, 450),
        ("ethiopia-shepherd", "衣索比亞", "牧羊人", "頂規水洗", "淺中焙", "柑橘 萊姆 阿薩姆", 500, 420),
        ("ethiopia-bensa", "衣索比亞", "西達摩 班莎", "日曬", "淺焙", "水蜜桃 柑橘 白花", 580, 500),
        ("kenya-kirinyaga", "肯亞", "基里尼雅加 限量頂級批次", "", "淺焙", "葡萄柚 黑醋栗 紅糖", 580, 500),
        ("costa-rica-torres", "哥斯大黎加", "托雷斯莊園", "百香蜜處理", "淺中焙", "百香果 水果酒 紅糖", 520, 450),
        ("indonesia-mandheling", "印尼", "頂級黃金曼特寧", "濕剝", "中焙", "藥草 堅果 焦糖", 480, 400),
    ]
    beans = [
        dict(zip(("id", "origin", "name", "process", "roast", "flavor", "price", "drip"), row))
        for row in records
    ]
    items = [dict(b, new=i in (4, 5)) for i, b in enumerate(beans)]
    return workspace(
        dict(version=1, beans=beans, labels=[], menus=[dict(month="2026-11", items=items)])
    )
