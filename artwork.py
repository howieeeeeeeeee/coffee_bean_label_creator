"""Render saved snapshots without consulting the latest bean records."""

import calendar
import json
from functools import lru_cache
from io import BytesIO
from itertools import groupby
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from studio import ORIGINS, REGIONS

STATIC = Path(__file__).parent / "static"
BOLD = "SourceHanSerifTW-Bold"
REGULAR = "SourceHanSerifTW-Regular"


@lru_cache(maxsize=80)
def font(family, size):
    return ImageFont.truetype(str(STATIC / "fonts" / f"{family}.otf"), size)


@lru_cache(maxsize=10)
def asset(name):
    with Image.open(STATIC / name) as source:
        return source.copy()


def line(draw, value, x, y, width, size, color, family=BOLD, *, tracking=0, left=False, shadow=False):
    """Center visible ink, shrinking long names before they reach the next column."""
    if not value:
        return 0
    face = font(family, size)
    length = face.getlength(value) + tracking * (len(value) - 1)
    if length > width:
        tracking = 0
        size = max(1, int(size * width / face.getlength(value)))
        face = font(family, size)
        length = face.getlength(value)
    pos = x if left else x - length / 2
    _, upper, _, lower = face.getbbox(value)
    top = round(y - (upper + lower) / 2)
    for part in value if tracking else [value]:
        if shadow:
            draw.text((round(pos) + 1, top + 2), part, font=face, fill="#575451")
        draw.text((round(pos), top), part, font=face, fill=color)
        pos += face.getlength(part) + tracking
    return length


@lru_cache(maxsize=7)
def country(name):
    # The original Ethiopia PNG duplicates Kenya. Use the same geographic
    # outlines as the library so the icons and printed silhouettes agree.
    rings = json.loads((STATIC / "origins.json").read_text())[name]
    points = [point for ring in rings for point in ring]
    size = tuple(max(axis) + 1 for axis in zip(*points))
    mask = Image.new("RGBA", size)
    draw = ImageDraw.Draw(mask)
    for ring in rings:
        draw.polygon([tuple(point) for point in ring], fill="#333333")
    return mask


def render_label(item, rotated=False):
    b = item["bean"]
    template = asset("template.png")
    handwritten = not item["date"]
    # Keep the original divider. Typeset the date in solid black for small prints.
    image = Image.new(template.mode, template.size, "white")
    image.paste(template.crop((0, 0, template.width, 960)), (0, -34 if handwritten else 0))
    if handwritten:
        english_y, process_y = 327, 395 if b["english"] else 360
        roast_y, flavor_y, map_y, map_height = 503, 574, 704, 182
    else:
        english_y, process_y = 337, 422 if b["english"] else 388
        roast_y, flavor_y, map_y, map_height = 550, 632, 816, 268
    draw = ImageDraw.Draw(image)
    center = image.width / 2
    line(draw, b["origin"], center, 88, 675, 64, "#333333", tracking=6)
    title = b["name"]
    if len(title) > 9:
        cut = title.find(" ", 3)
        if cut < 0 or cut > len(title) - 3:
            cut = len(title) // 2
        for part, y in zip([title[:cut], title[cut:]], [177, 259]):
            line(draw, part.strip(), center, y, 690, 72, "#222222")
    else:
        line(draw, title, center, 220, 690, 114, "#222222")
    line(draw, b["english"], center, english_y, 690, 44, "#484848")
    line(draw, b["process"], center, process_y, 688, 60, "#333333", tracking=4)
    line(draw, b["roast"], center, roast_y, 690, 56, "#333333", tracking=4)
    line(draw, b["flavor"], center, flavor_y, 710, 49, "#333333")
    origin = country(b["origin"])
    scale = min(590 / origin.width, map_height / origin.height)
    icon = origin.resize(
        (round(origin.width * scale), round(origin.height * scale)), Image.Resampling.LANCZOS
    )
    image.paste(icon, ((image.width - icon.width) // 2, map_y - icon.height // 2), icon)
    heading = "烘焙日期:"
    face = font(BOLD, 58)
    mask, (dx, dy) = face.getmask2(heading, stroke_width=1)
    left, _, right, bottom = mask.getbbox()
    # Leave the last 325 px (10 mm) completely clear for handwriting.
    y = (869 if handwritten else 1030) - bottom - dy
    x = round(center - (left + right) / 2) - dx
    draw.text((x, y), heading, fill="black", font=face, stroke_width=1)
    line(draw, item["date"], center, 1095, 690, 56, "#000000", BOLD, tracking=3)
    return image.transpose(Image.Transpose.ROTATE_90) if rotated else image


def menu_sections(menu):
    """Keep the original regional layout unless the chosen order mixes regions."""
    def region(b):
        return ORIGINS[b["origin"]][1]

    items = menu["items"]
    if not menu.get("customOrder"):
        items = sorted(items, key=lambda b: list(REGIONS).index(region(b)))
    groups = [(name, list(rows)) for name, rows in groupby(items, region)]
    if len({name for name, _ in groups}) != len(groups):
        return [(None, items)]
    return groups


def render_menu(menu):
    # Layout units follow the supplied 960 × 1706 reference. Render at double size.
    image = asset("images/menu.png").resize((1920, 3414), Image.Resampling.LANCZOS)
    draw = ImageDraw.Draw(image)

    def text(value, x, y, width, size, color="#262422", family=REGULAR, **kwargs):
        return line(draw, value, x * 2, y * 2, width * 2, round(size * 2), color, family, **kwargs) / 2

    year, month = map(int, menu["month"].split("-"))
    text(f"{month}月", 150, 142, 170, 50, "#383633", BOLD, tracking=6)
    month_width = text(calendar.month_name[month], 72, 190, 180, 20, "#302b28", BOLD, left=True, tracking=4)
    text(str(year), 82 + month_width, 192, 65, 16, "#302b28", BOLD, left=True, tracking=2)
    groups = menu_sections(menu)
    count = len(menu["items"])
    # Keep the type large for short lists and tighten only the row spacing at ten.
    row = min(152, (1270 - 72 * len(groups) - 24 * (len(groups) - 1)) / count)
    y = 270
    for region, items in groups:
        if region:
            draw.polygon(
                [(110, 2 * y + 48), (110, 2 * y + 94), (150, 2 * y + 71)], outline="#eeebe6", width=2
            )
            text(region, 93, y + 34, 550, 41, "#403b38", BOLD, left=True, tracking=8)
            y += 72
        else:
            y += 48
        for b in items:
            mid = y + row * 0.43
            if b["new"]:
                draw.rectangle((140, 2 * mid - 84, 252, 2 * mid - 15), fill="#59453a")
                text("New", 98, mid - 25, 50, 16, "white", REGULAR, tracking=3)
            title = "  ".join(filter(None, (b["origin"], b["name"], b["process"])))
            notes = "  /  ".join(filter(None, (b["roast"], b["flavor"])))
            text(
                title,
                382 if b["new"] else 355,
                mid - 24,
                484 if b["new"] else 548,
                29,
                "#ffffff",
                BOLD,
                tracking=4,
                shadow=True,
            )
            text(notes, 365, mid + 24, 533, 22, "#211e1d", REGULAR, tracking=3)
            draw.rectangle((1288, 2 * mid - 69, 1308, 2 * mid + 69), fill="#e1dada")
            for key, unit, dy in [("price", "半磅豆包", -22), ("drip", "十入濾掛", 22)]:
                if b[key] is not None:
                    text(
                        f"NT.{b[key]} / {unit}",
                        677,
                        mid + dy,
                        215,
                        22,
                        "#1e1b1a",
                        left=True,
                        tracking=2,
                    )
            y += row
        y += 24
    return image


def render_sheet(sheet):
    out = BytesIO()
    pdf = canvas.Canvas(out, pagesize=A4, pageCompression=1, pdfVersion=(1, 6))
    pdf.setViewerPreference("PrintScaling", "None")
    pdf.setTitle("Coffee labels | A4")
    layout = sheet["layout"]
    w, h = layout["width"], layout["height"]
    capacity = layout["cols"] * layout["rows"]

    def position(slot):
        row, col = divmod(slot % capacity, layout["cols"])
        x = layout["left"] + col * (w + layout["gapX"])
        top = layout["top"] + row * (h + layout["gapY"])
        return x * mm, A4[1] - (top + h) * mm

    if sheet.get("calibration"):
        pdf.setTitle("L2437 | A4 | 100%")
        pdf.setLineWidth(0.15 * mm)
        pdf.setStrokeGray(0.45)
        for slot in range(capacity):
            x, y = position(slot)
            pdf.rect(x, y, w * mm, h * mm)
            cx, cy = x + w * mm / 2, y + h * mm / 2
            pdf.line(cx - 2 * mm, cy, cx + 2 * mm, cy)
            pdf.line(cx, cy - 2 * mm, cx, cy + 2 * mm)
        pdf.setFont("Helvetica-Bold", 8)
        x, y = position(layout["cols"] // 2)
        pdf.drawCentredString(x + w * mm / 2, y + (h - 6) * mm, "TOP  /  L2437")
        pdf.drawCentredString(x + w * mm / 2, y + 4 * mm, "A4   100%")
        # A fixed ruler distinguishes print scaling from a feed offset.
        _, y = position(capacity // 2)
        y += 7 * mm
        pdf.setStrokeGray(0)
        pdf.setLineWidth(0.3 * mm)
        pdf.line(55 * mm, y, 155 * mm, y)
        for x in (55, 155):
            pdf.line(x * mm, y - 1.5 * mm, x * mm, y + 1.5 * mm)
        pdf.drawCentredString(105 * mm, y - 4 * mm, "100 mm")

    slot = 0
    for item in sheet["items"]:
        image = render_label(item, rotated=w > h)
        # Reuse one PDF image per design, even over multiple pages.
        name = f"label{slot}"
        pdf.beginForm(name, 0, 0, w * mm, h * mm)
        pdf.drawImage(ImageReader(image), 0, 0, w * mm, h * mm)
        pdf.endForm()
        for _ in range(item["qty"]):
            if slot and slot % capacity == 0:
                pdf.showPage()
            pdf.saveState()
            pdf.translate(*position(slot))
            pdf.doForm(name)
            pdf.restoreState()
            slot += 1
    pdf.save()
    out.seek(0)
    return out
