"""Rebuild the Ao Sen web art set from the Calico source folder.

Usage: python -I prepare-art.py [--src DIR] [--out DIR] [--only GROUP ...] [--sheet FILE]
Needs Pillow, numpy and scipy. Source images are only read.
"""
import argparse
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull

DEFAULT_SRC = Path(r"C:\Users\XGame Global\Downloads\Calico")
DEFAULT_OUT = Path(r"C:\Users\XGame Global\Downloads\game-skills-kit\ao-sen\apps\web\public\art")

COLORS = ["pink", "teal", "yellow", "purple", "orange", "green"]
PATTERNS = ["wave", "dew", "vein", "blossom", "cloud", "scale"]
CREATURES = [
    ["frog", "snail", "crab", "dragonfly", "perch"],
    ["duck", "heron", "turtle", "koi", "goldCarp"],
]
STICKERS = ["happy", "laugh", "shock", "think", "sad", "cheer"]

ICON_FILES = {
    "wave": "Wavy Hexagon Ocean Icon-1.png",
    "dew": "Monochrome Bubble Hexagon Pattern-2.png",
    "vein": "Hexagonal Leaf Vein Starburst-3.png",
    "blossom": "Seamless Black and White Flower Pattern-4.png",
    "cloud": "Vietnamese Cloud Pattern Hexagon-5.png",
    "scale": "Hexagonal Fish Scale Pattern-6.png",
}
LOTUS_FILES = {
    "pink": "Watercolor Pink Lotus Lily Pad Token-1.png",
    "teal": "Watercolor Lotus Token on Lily Pad-2.png",
    "yellow": "Golden Lotus on a Watercolor Lily Pad-3.png",
    "purple": "Watercolor Purple Lotus Token-4.png",
    "orange": "Watercolor Orange Lotus Token-5.png",
}
STONE_FILES = {
    "twoTwoTwo": "Mossy Hexagonal Stone Emblem-1.png",
    "fourTwo": "Mossy Engraved Hexagonal Stone Tile-2.png",
    "threeThree": "Mossy Hexagonal Lotus Stone Tile-3.png",
    "sixDiff": "Watercolor Mossy Hexagonal Stone Tile-4.png",
    "threeTwoOne": "Hexagonal Stone Tile with Lotus Carving-5.png",
    "twoTwoOneOne": "Mossy Hexagonal Stone Token-6.png",
}
BUTTON_NAMES = ["pink", "teal", "cream", "gray"]

ATLAS = "Ao Sen Lotus Pond Game Asset Atlas-3.png"
BOARD = "Ao Sen Watercolor Game Asset Board-2.png"
COLLAGE = "Lotus Pond Game Asset Collage-1.png"

BLOSSOM_HEX = (10, -85, 400)
CREATURE_SHEETS = [
    (ATLAS, (640, 270, 1536, 625), [5, 5], 6),
    (BOARD, (656, 245, 1536, 610), [4, 6], 6),
    (COLLAGE, (680, 385, 1536, 690), [5, 5], 2),
]
ATLAS_GREEN_LOTUS_REGION = (1246, 640, 1392, 760)
ATLAS_TURTLE_REGION = (1290, 720, 1536, 980)
BOARD_DUCK_REGION = (1270, 640, 1536, 910)
COLLAGE_FROG_REGION = (1260, 690, 1536, 980)
ATLAS_WATER_REGION = (428, 0, 895, 268)
STICKER_CELLS = [(0, 0, 512, 512), (512, 0, 1024, 512), (1024, 0, 1536, 512),
                 (0, 512, 512, 1024), (512, 512, 1024, 1024), (1024, 512, 1536, 1024)]


class Ctx:
    def __init__(self, src, out):
        self.src = Path(src)
        self.out = Path(out)
        self.written = []
        self.orientation = {}
        self.notes = []
        self._cache = {}

    def load(self, name):
        if name not in self._cache:
            self._cache[name] = np.asarray(Image.open(self.src / name).convert("RGB"))
        return self._cache[name]

    def save(self, group, name, img, fmt="png"):
        self.out.mkdir(parents=True, exist_ok=True)
        path = self.out / name
        if fmt == "jpg":
            Image.fromarray(img).convert("RGB").save(path, quality=82, optimize=True)
        else:
            Image.fromarray(img, "RGBA").save(path, optimize=True)
        self.written.append((group, name, path))
        return path


def crop(rgb, box):
    x0, y0, x1, y1 = box
    return rgb[y0:y1, x0:x1]


def border_median(a):
    edge = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    return np.median(edge, axis=0)


def cutout(rgb, t_out=10.0, floor=25.0, band=3):
    a = rgb.astype(np.float32)
    bg = border_median(a)
    d = np.abs(a - bg).max(axis=2)
    labels, _ = ndi.label(d <= t_out)
    ids = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    outside = np.isin(labels, ids[ids > 0])
    core = ndi.distance_transform_edt(~outside) > band
    reach = ndi.grey_dilation(np.where(outside, 0.0, d), size=(2 * band + 1, 2 * band + 1))
    dref = np.maximum(reach, floor)
    in_band = ~outside & ~core
    alpha = np.where(core, 1.0, np.clip(d / dref, 0.0, 1.0))
    alpha[outside] = 0.0
    cover = np.clip(d / dref, 0.25, 1.0)[..., None]
    unmixed = np.clip(bg + (a - bg) / cover, 0, 255)
    color = np.where(in_band[..., None], unmixed, a)
    return np.dstack([color, alpha * 255.0]).round().astype(np.uint8)


def sealed_cutout(rgb, t=4.0, seal=10):
    a = rgb.astype(np.float32)
    d = np.abs(a - border_median(a)).max(axis=2)
    solid = ndi.binary_fill_holes(ndi.binary_closing(d > t, iterations=seal))
    alpha = ndi.gaussian_filter(solid.astype(np.float32), 0.8)
    return np.dstack([a, alpha * 255.0]).round().astype(np.uint8)


def keep_components(img, min_frac=0.02, merge=4):
    solid = img[..., 3] > 40
    labels, n = ndi.label(ndi.binary_dilation(solid, iterations=merge))
    if n <= 1:
        return img
    sizes = np.asarray(ndi.sum(solid, labels, range(1, n + 1)))
    keep = np.nonzero(sizes >= min_frac * sizes.max())[0] + 1
    out = img.copy()
    out[~np.isin(labels, keep), 3] = 0
    return out


def components(img, merge, min_area):
    solid = img[..., 3] > 40
    labels, _ = ndi.label(ndi.binary_dilation(solid, iterations=merge) if merge else solid)
    pieces = []
    for i, sl in enumerate(ndi.find_objects(labels), start=1):
        own = labels[sl] == i
        if int((solid[sl] & own).sum()) >= min_area:
            piece = img[sl].copy()
            piece[~own, 3] = 0
            cy = (sl[0].start + sl[0].stop) / 2
            cx = (sl[1].start + sl[1].stop) / 2
            pieces.append((cy, cx, piece))
    return pieces


def reading_order(pieces, row_sizes):
    by_row = sorted(pieces, key=lambda p: p[0])
    ordered, start = [], 0
    for size in row_sizes:
        ordered += sorted(by_row[start:start + size], key=lambda p: p[1])
        start += size
    return [p[2] for p in ordered]


def trim(img, level=8):
    ys, xs = np.nonzero(img[..., 3] > level)
    return img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def resize(img, size):
    return np.asarray(Image.fromarray(img, "RGBA").resize(size, Image.LANCZOS))


def fit_width(img, width):
    h, w = img.shape[:2]
    return resize(img, (width, max(1, round(h * width / w))))


def fit_long(img, side):
    h, w = img.shape[:2]
    k = side / max(h, w)
    return resize(img, (max(1, round(w * k)), max(1, round(h * k))))


def sharpen(img, radius=1.0, percent=70):
    rgb = Image.fromarray(img[..., :3]).filter(ImageFilter.UnsharpMask(radius, percent, 2))
    return np.dstack([np.asarray(rgb), img[..., 3]])


def pad_square(img, side):
    canvas = np.zeros((side, side, 4), np.uint8)
    h, w = img.shape[:2]
    y, x = (side - h) // 2, (side - w) // 2
    canvas[y:y + h, x:x + w] = img
    return canvas


def hex_orientation(img):
    solid = img[..., 3] > 128
    ys, xs = np.nonzero(solid)
    h = ys.max() - ys.min() + 1
    w = xs.max() - xs.min() + 1
    band = solid[ys.min():ys.min() + max(2, h // 50)]
    return "flat-top" if band.any(axis=0).sum() / w > 0.3 else "pointy-top"


def lum(rgb):
    return rgb.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)


def white_on_alpha(alpha):
    a = np.clip(alpha, 0, 255).round().astype(np.uint8)
    return np.dstack([np.full_like(a, 255)] * 3 + [a])


def pointy_hex_clip(img, inset=2.0):
    solid = img[..., 3] > 128
    h, w = solid.shape
    yy, xx = np.mgrid[0:h, 0:w]
    ys, xs = np.nonzero(solid)
    coverage = np.ones((h, w), np.float32)
    for degrees in range(0, 360, 60):
        nx, ny = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
        reach = (xs * nx + ys * ny).max()
        inside = reach - inset - (xx * nx + yy * ny) + 0.5
        coverage = np.minimum(coverage, np.clip(inside, 0.0, 1.0))
    out = img.copy()
    out[..., 3] = (img[..., 3] * coverage).round().astype(np.uint8)
    return out


def build_tiles(ctx):
    cut = cutout(ctx.load("Watercolor Hex Tile Pattern Grid.png"), t_out=20)
    pieces = components(cut, merge=0, min_area=5000)
    assert len(pieces) == 36, len(pieces)
    for i, piece in enumerate(reading_order(pieces, [6] * 6)):
        tile = fit_width(pointy_hex_clip(trim(piece)), 256)
        ctx.orientation.setdefault("tiles", Counter())[hex_orientation(tile)] += 1
        ctx.save("tiles", f"tile_{COLORS[i // 6]}_{PATTERNS[i % 6]}.png", tile)


def hex_polygon(cx, cy, radius):
    return [(cx + radius * np.cos(np.radians(90 + 60 * k)), cy - radius * np.sin(np.radians(90 + 60 * k)))
            for k in range(6)]


def supersampled_mask(size, polygon, scale=4):
    big = Image.new("L", (size[0] * scale, size[1] * scale), 0)
    ImageDraw.Draw(big).polygon([(x * scale, y * scale) for x, y in polygon], fill=255)
    return np.asarray(big.resize(size, Image.LANCZOS)).astype(np.float32)


def build_icons(ctx):
    for name, file in ICON_FILES.items():
        light = lum(ctx.load(file))
        h, w = light.shape
        extent = light
        if name == "cloud":
            rows = np.nonzero((light < 64).any(axis=1))[0]
            pts = []
            for y in rows:
                xs = np.nonzero(light[y] < 64)[0]
                pts += [(xs.min(), y), (xs.max(), y)]
            pts = np.array(pts, np.float64)
            hull = [tuple(pts[v]) for v in ConvexHull(pts).vertices]
            extent = ndi.grey_erosion(supersampled_mask((w, h), hull), size=(5, 5))
        elif name == "blossom":
            cx, cy, radius = w / 2 + BLOSSOM_HEX[0], h / 2 + BLOSSOM_HEX[1], BLOSSOM_HEX[2]
            extent = supersampled_mask((w, h), hex_polygon(cx, cy, radius))
        alpha = light if extent is light else light * extent / 255.0
        ys, xs = np.nonzero(extent > 128) if extent is not light else np.nonzero(light > 20)
        icon = white_on_alpha(alpha)[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        ctx.save("icons", f"pattern_{name}.png", pad_square(fit_long(icon, 128), 128))


def finish_creature(piece):
    return sharpen(fit_long(trim(piece), 256))


def build_creatures(ctx):
    ids = [i for row in CREATURES for i in row]
    best = {}
    for file, region, row_sizes, merge in CREATURE_SHEETS:
        cut = cutout(crop(ctx.load(file), region), t_out=12)
        pieces = components(cut, merge=merge, min_area=3000)
        assert len(pieces) == 10, (file, len(pieces))
        for creature_id, piece in zip(ids, reading_order(pieces, row_sizes)):
            area = int((piece[..., 3] > 40).sum())
            if creature_id not in best or area > best[creature_id][0]:
                best[creature_id] = (area, file, piece)
    for creature_id in ids:
        _, file, piece = best[creature_id]
        ctx.notes.append(f"creature_{creature_id} <- {file}")
        ctx.save("creatures", f"creature_{creature_id}.png", finish_creature(piece))


def circle_avatar(rgb, size=256, inset=2.0):
    a = rgb.astype(np.float32)
    d = np.abs(a - border_median(a)).max(axis=2)
    solid = ndi.binary_opening(d > 14, structure=np.ones((3, 3)), iterations=12)
    labels, n = ndi.label(solid)
    sizes = ndi.sum(solid, labels, range(1, n + 1))
    ys, xs = np.nonzero(labels == (int(np.argmax(sizes)) + 1))
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    radius = ((xs.max() - xs.min()) + (ys.max() - ys.min())) / 4 + 1
    h, w = d.shape
    yy, xx = np.mgrid[0:h, 0:w]
    alpha = np.clip(radius - inset - np.hypot(xx - cx, yy - cy) + 0.5, 0, 1)
    img = np.dstack([a, alpha * 255.0]).round().astype(np.uint8)
    x0, y0, x1, y1 = (int(round(v)) for v in (cx - radius, cy - radius, cx + radius, cy + radius))
    return resize(img[y0:y1, x0:x1], (size, size))


def build_avatars(ctx):
    sources = {
        "frog": (COLLAGE, COLLAGE_FROG_REGION),
        "duck": (BOARD, BOARD_DUCK_REGION),
        "turtle": (ATLAS, ATLAS_TURTLE_REGION),
    }
    for name, (file, region) in sources.items():
        ctx.save("avatars", f"avatar_{name}.png", circle_avatar(crop(ctx.load(file), region)))


def build_lotus(ctx):
    for color, file in LOTUS_FILES.items():
        cut = keep_components(cutout(ctx.load(file), t_out=12), min_frac=0.3)
        ctx.save("lotus", f"lotus_{color}.png", fit_width(trim(cut), 256))
    cut = keep_components(cutout(crop(ctx.load(ATLAS), ATLAS_GREEN_LOTUS_REGION), t_out=12), min_frac=0.3)
    ctx.save("lotus", "lotus_green.png", sharpen(fit_width(trim(cut), 256)))


def build_stones(ctx):
    for kind, file in STONE_FILES.items():
        cut = keep_components(cutout(ctx.load(file), t_out=12), min_frac=0.3)
        stone = fit_width(trim(cut), 384)
        ctx.orientation.setdefault("stones", Counter())[hex_orientation(stone)] += 1
        ctx.save("stones", f"stone_{kind}.png", stone)


def build_ui(ctx):
    logo = keep_components(cutout(ctx.load("AO SEN Lotus Leaf Logo.png"), t_out=10), min_frac=0.01, merge=6)
    ctx.save("ui", "logo.png", fit_width(trim(logo), 1400))

    frame = keep_components(cutout(ctx.load("Bamboo Lotus Parchment Frame.png"), t_out=10), min_frac=0.3)
    ctx.save("ui", "frame.png", fit_width(trim(frame), 1000))

    buttons = cutout(ctx.load("Watercolor Bamboo Buttons with Lotus Accents.png"), t_out=10)
    pieces = components(buttons, merge=6, min_area=20000)
    assert len(pieces) == 4, len(pieces)
    for name, piece in zip(BUTTON_NAMES, reading_order(pieces, [2, 2])):
        ctx.save("ui", f"btn_{name}.png", fit_width(trim(piece), 480))

    sheet = ctx.load("Chibi Frogs in Conical Hats Sticker Sheet.png")
    for name, cell in zip(STICKERS, STICKER_CELLS):
        sticker = keep_components(sealed_cutout(crop(sheet, cell)), min_frac=0.005, merge=4)
        ctx.save("ui", f"stickers_{name}.png", fit_long(trim(sticker), 192))

    leaf = keep_components(cutout(ctx.load("Watercolor Lotus Leaf Hexagon Tile.png"), t_out=10), min_frac=0.3)
    ctx.save("ui", "leaf.png", fit_width(trim(leaf), 256))


def to_jpeg_width(rgb, width):
    h, w = rgb.shape[:2]
    return np.asarray(Image.fromarray(rgb).resize((width, round(h * width / w)), Image.LANCZOS))


def build_backgrounds(ctx):
    ctx.save("backgrounds", "bg_menu.jpg", to_jpeg_width(ctx.load("Watercolor Lotus Pond Menu.png"), 1920), "jpg")
    ctx.save("backgrounds", "bg_key.jpg", to_jpeg_width(ctx.load("Golden Lotus Pond at Sunset.png"), 1920), "jpg")
    region = crop(ctx.load(ATLAS), ATLAS_WATER_REGION)
    panel = np.abs(region.astype(np.int16) - border_median(region)).max(axis=2) > 14
    ys, xs = np.nonzero(ndi.binary_opening(panel, iterations=3))
    inset = 3
    water = region[ys.min() + inset:ys.max() + 1 - inset, xs.min() + inset:xs.max() + 1 - inset]
    ctx.save("backgrounds", "water.jpg", to_jpeg_width(water, 1024), "jpg")


GROUPS = {
    "tiles": build_tiles,
    "icons": build_icons,
    "creatures": build_creatures,
    "avatars": build_avatars,
    "lotus": build_lotus,
    "stones": build_stones,
    "ui": build_ui,
    "backgrounds": build_backgrounds,
}


def contact_sheet(ctx, path, cell=120, cols=8):
    items = [(n, p) for _, n, p in ctx.written]
    rows = (len(items) + cols - 1) // cols
    label_h = 12
    panel_w, panel_h = cols * cell, rows * (cell + label_h)
    sheet = Image.new("RGB", (panel_w * 2, panel_h))
    sheet.paste((128, 128, 128), (0, 0, panel_w, panel_h))
    sheet.paste((28, 30, 36), (panel_w, 0, panel_w * 2, panel_h))
    draw = ImageDraw.Draw(sheet)
    for i, (name, p) in enumerate(items):
        thumb = Image.open(p).convert("RGBA")
        thumb.thumbnail((cell - 8, cell - 8), Image.LANCZOS)
        x, y = (i % cols) * cell, (i // cols) * (cell + label_h)
        for off in (0, panel_w):
            sheet.paste(thumb, (off + x + (cell - thumb.width) // 2, y + (cell - thumb.height) // 2), thumb)
            draw.text((off + x + 2, y + cell), name[:22], fill=(255, 255, 80))
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path, quality=88)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--src", default=str(DEFAULT_SRC))
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    parser.add_argument("--only", nargs="*", choices=list(GROUPS))
    parser.add_argument("--sheet")
    args = parser.parse_args()
    ctx = Ctx(args.src, args.out)
    for group in args.only or GROUPS:
        GROUPS[group](ctx)
        print(group, sum(1 for g, _, _ in ctx.written if g == group), "files")
    for note in ctx.notes:
        print(note)
    for group, counts in ctx.orientation.items():
        print(group, "orientation", dict(counts))
    if args.sheet:
        contact_sheet(ctx, args.sheet)


if __name__ == "__main__":
    main()
