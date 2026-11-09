#!/usr/bin/env python3
"""Generate a small, self-contained demo library for LumiShelf."""
from __future__ import annotations

import math
import subprocess
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SAMPLES = ROOT / "samples"
FFMPEG = next((ROOT / "vendor").rglob("ffmpeg*.exe"))
rng = np.random.default_rng(20261106)

for folder in (SAMPLES, SAMPLES / "旅行", SAMPLES / "创作", SAMPLES / "视频"):
    folder.mkdir(parents=True, exist_ok=True)


def vignette(arr: np.ndarray, strength: float = 0.32) -> np.ndarray:
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    nx = (xx - w / 2) / (w / 2)
    ny = (yy - h / 2) / (h / 2)
    radius = np.sqrt(nx * nx + ny * ny)
    mask = np.clip(1 - strength * np.maximum(0, radius - 0.35) ** 1.6, 0, 1)[..., None]
    return np.clip(arr * mask, 0, 255)


def grain(arr: np.ndarray, amount: float = 4.0) -> np.ndarray:
    noise = rng.normal(0, amount, arr.shape[:2])[..., None]
    return np.clip(arr + noise, 0, 255)


def save_jpeg(array: np.ndarray, path: Path, quality: int = 91) -> None:
    arr = grain(vignette(array.astype(np.float32)), 3.2).astype(np.uint8)
    Image.fromarray(arr, "RGB").save(path, "JPEG", quality=quality, subsampling=1, optimize=True)


def lerp_color(c1, c2, t):
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))


def vertical_gradient(w, h, stops):
    y = np.linspace(0, 1, h)
    arr = np.zeros((h, w, 3), np.float32)
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        mask = (y >= p0) & (y <= p1)
        local = (y[mask] - p0) / max(1e-6, p1 - p0)
        for ch in range(3):
            arr[mask, :, ch] = c0[ch] + (c1[ch] - c0[ch]) * local[:, None]
    return arr


def add_glow(arr, cx, cy, radius, color, strength=1.0):
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    glow = np.exp(-(dist / radius) ** 2) * strength
    for i in range(3):
        arr[..., i] += glow * color[i]
    return arr


def mountain_layer(arr, base_y, amplitude, color, seed, softness=0.0):
    h, w = arr.shape[:2]
    x = np.arange(w)
    rng2 = np.random.default_rng(seed)
    ridge = np.zeros(w)
    for k in range(1, 7):
        ridge += rng2.uniform(0.2, 1.0) / k * np.sin(2 * math.pi * k * x / w + rng2.uniform(0, 6.28))
    ridge = base_y + ridge * amplitude
    yy = np.arange(h)[:, None]
    mask = yy >= ridge[None, :]
    layer = np.zeros((h, w, 3), np.float32)
    layer[:] = color
    alpha = 1.0
    arr[mask] = arr[mask] * (1 - alpha) + layer[mask] * alpha
    if softness:
        # a thin atmospheric band above the ridge
        band = np.exp(-((yy - ridge[None, :]) / softness) ** 2) * (yy < ridge[None, :])
        for i in range(3):
            arr[..., i] += band * 24
    return arr


def make_dawn_valley():
    w, h = 1600, 1067
    arr = vertical_gradient(w, h, [
        (0.0, (13, 22, 38)), (0.35, (37, 56, 75)), (0.56, (125, 112, 111)),
        (0.68, (225, 166, 116)), (0.76, (38, 45, 46)), (1.0, (18, 25, 25)),
    ])
    arr = add_glow(arr, w * 0.68, h * 0.58, w * 0.2, (255, 190, 123), 0.5)
    # sun
    yy, xx = np.mgrid[0:h, 0:w]
    dist = np.sqrt((xx - w * 0.68) ** 2 + (yy - h * 0.57) ** 2)
    sun = np.clip(1 - dist / 34, 0, 1)[..., None]
    arr = arr * (1 - sun) + np.array([255, 231, 188]) * sun
    arr = mountain_layer(arr, h * 0.59, 78, (92, 103, 110), 4, 16)
    arr = mountain_layer(arr, h * 0.67, 108, (55, 69, 74), 8, 12)
    arr = mountain_layer(arr, h * 0.77, 132, (32, 45, 47), 12, 9)
    arr = mountain_layer(arr, h * 0.9, 100, (16, 24, 24), 19, 6)
    # mist bands
    x = np.arange(w)
    for base, alpha in [(h * 0.62, 0.18), (h * 0.715, 0.12)]:
        band = np.exp(-((np.arange(h)[:, None] - base - 16 * np.sin(x[None, :] / 140)) / 11) ** 2) * alpha
        for i in range(3):
            arr[..., i] += band * (175 if i == 2 else 205)
    save_jpeg(arr, SAMPLES / "晨雾山谷.jpg")


def make_coast():
    w, h = 1440, 960
    arr = vertical_gradient(w, h, [
        (0.0, (26, 42, 64)), (0.28, (110, 90, 105)), (0.48, (221, 132, 91)),
        (0.56, (253, 186, 119)), (0.57, (49, 63, 74)), (1.0, (11, 24, 33)),
    ])
    arr = add_glow(arr, w * 0.58, h * 0.53, w * 0.3, (255, 166, 96), 0.6)
    yy, xx = np.mgrid[0:h, 0:w]
    dist = np.sqrt((xx - w * 0.58) ** 2 + (yy - h * 0.52) ** 2)
    sun = np.clip(1 - dist / 50, 0, 1)[..., None]
    arr = arr * (1 - sun) + np.array([255, 225, 172]) * sun
    # clouds
    cloud = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(cloud)
    for cx, cy, rx, ry in [(300, 270, 240, 26), (590, 220, 300, 19), (980, 300, 250, 22), (1230, 240, 160, 14)]:
        d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=80)
    cloud = cloud.filter(ImageFilter.GaussianBlur(22))
    carr = np.asarray(cloud, np.float32)[..., None] / 255
    arr = arr * (1 - carr * 0.45) + np.array([244, 174, 151]) * carr * 0.45
    # sea shimmer
    y = np.arange(h)
    sea_mask = y >= int(h * 0.57)
    for row in np.where(sea_mask)[0]:
        t = (row - h * 0.57) / (h * 0.43)
        if t < 0:
            continue
        line = np.zeros(w, np.float32)
        for k in range(5):
            cy = row
            cx = w * 0.58 + math.sin(row / 15 + k * 1.7) * (60 + 340 * t)
            width = 5 + 45 * t
            amp = (1 - k / 7) * (1 - t * 0.4)
            line += np.exp(-((np.arange(w) - cx) / width) ** 2) * amp
        tint = np.array([255, 167 + 40 * t, 103 + 20 * t])
        arr[row] += line[:, None] * tint * 0.7
    # foreground rocks
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    d.polygon([(0, 790), (160, 720), (290, 790), (390, 860), (0, 960)], fill=(8, 13, 17, 255))
    d.polygon([(1180, 820), (1300, 740), (1440, 790), (1440, 960), (1220, 960)], fill=(7, 12, 15, 255))
    arr = Image.alpha_composite(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA"), overlay).convert("RGB")
    save_jpeg(np.asarray(arr).astype(np.float32), SAMPLES / "旅行" / "海岸余晖.jpg")


def make_city():
    w, h = 1600, 1067
    arr = vertical_gradient(w, h, [
        (0.0, (7, 12, 24)), (0.5, (22, 30, 51)), (0.62, (55, 44, 57)), (0.75, (9, 16, 27)), (1.0, (5, 10, 17)),
    ])
    # moon haze
    arr = add_glow(arr, w * 0.2, h * 0.18, 220, (66, 92, 130), 0.7)
    yy, xx = np.mgrid[0:h, 0:w]
    dist = np.sqrt((xx - w * 0.2) ** 2 + (yy - h * 0.18) ** 2)
    moon = np.clip(1 - dist / 28, 0, 1)[..., None]
    arr = arr * (1 - moon) + np.array([220, 228, 236]) * moon
    horizon = int(h * 0.74)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    x = -20
    rng2 = np.random.default_rng(31)
    while x < w:
        bw = int(rng2.integers(38, 112))
        bh = int(rng2.integers(90, 330))
        top = horizon - bh
        d.rectangle((x, top, x + bw, horizon), fill=(8, 13, 23))
        # antenna
        if rng2.random() < 0.3:
            ax = x + bw // 2
            d.line((ax, top, ax, top - 30), fill=(30, 37, 47), width=2)
        for wy in range(top + 12, horizon - 10, 14):
            for wx in range(x + 7, x + bw - 6, 11):
                if rng2.random() < 0.45:
                    c = (235, 184, 99) if rng2.random() < 0.7 else (137, 207, 220)
                    d.rectangle((wx, wy, wx + 4, wy + 5), fill=c)
        x += bw + int(rng2.integers(3, 14))
    arr = np.asarray(img, np.float32)
    # water reflection
    reflect = arr[horizon - 280:horizon][::-1]
    for i in range(reflect.shape[0]):
        row = horizon + i
        if row >= h:
            break
        alpha = 0.35 * (1 - i / 280)
        arr[row] = arr[row] * (1 - alpha) + reflect[i] * alpha * 0.55
    # glow bloom
    bright = np.clip(arr - 180, 0, 255)
    bloom = np.asarray(Image.fromarray(bright.astype(np.uint8)).filter(ImageFilter.GaussianBlur(16)), np.float32)
    arr = arr + bloom * 0.6
    # water ripples
    for row in range(horizon, h):
        if row % 4 == 0:
            shift = int(8 * math.sin(row / 17))
            arr[row] = np.roll(arr[row], shift, axis=0) * 0.98
    save_jpeg(arr, SAMPLES / "午夜城市.jpg")


def make_dunes():
    w, h = 1200, 1500
    arr = vertical_gradient(w, h, [
        (0.0, (43, 45, 58)), (0.4, (158, 122, 99)), (0.55, (231, 182, 125)),
        (0.7, (207, 143, 92)), (1.0, (76, 48, 38)),
    ])
    arr = add_glow(arr, w * 0.7, h * 0.35, 300, (255, 199, 133), 0.8)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img, "RGBA")
    # layered dune curves
    layers = [
        (h * 0.55, (196, 134, 91, 255), 100),
        (h * 0.65, (161, 100, 71, 255), 80),
        (h * 0.78, (113, 67, 54, 255), 70),
        (h * 0.9, (66, 40, 35, 255), 50),
    ]
    for base, color, amp in layers:
        pts = []
        for x in range(-20, w + 40, 8):
            yy = base + amp * math.sin(x / 260 + base) + amp * 0.35 * math.sin(x / 91 + 1.7)
            pts.append((x, yy))
        pts += [(w + 40, h + 20), (-20, h + 20)]
        d.polygon(pts, fill=color)
    # wind ripples
    for i in range(70):
        y = int(h * 0.66 + rng.random() * h * 0.32)
        x = int(rng.random() * w)
        length = int(30 + rng.random() * 160)
        d.line((x, y, x + length, y + int(rng.normal(0, 2))), fill=(255, 220, 180, 28), width=1)
    arr = np.asarray(img, np.float32)
    save_jpeg(arr, SAMPLES / "旅行" / "沙丘光影.jpg")


def leaf_mask(size=600):
    im = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(im)
    cx, cy = size / 2, size / 2
    pts = []
    for t in np.linspace(0, math.pi * 2, 200):
        r = math.sin(t) * (0.32 + 0.06 * math.sin(6 * t))
        pts.append((cx + r * size * math.cos(t), cy + r * size * 0.62 * math.sin(t)))
    d.polygon(pts, fill=230)
    d.line((cx, cy - size * 0.3, cx, cy + size * 0.31), fill=100, width=4)
    for k in range(-8, 9):
        yy = cy + k * 16
        spread = max(6, size * 0.26 * (1 - abs(k) / 10))
        d.line((cx, yy, cx + spread, yy - 18), fill=75, width=2)
        d.line((cx, yy, cx - spread, yy - 18), fill=75, width=2)
    return im


def make_botanical():
    w, h = 1400, 1050
    arr = vertical_gradient(w, h, [(0, (12, 36, 31)), (0.5, (27, 73, 51)), (1.0, (9, 28, 22))])
    arr = add_glow(arr, w * 0.78, h * 0.14, 420, (131, 174, 92), 1.0)
    base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
    leaf = leaf_mask(620)
    tints = [(68, 125, 79), (87, 146, 92), (49, 101, 65), (108, 158, 90), (57, 112, 74)]
    positions = [(20, 260, -34, 1.3), (270, 120, 20, 1.15), (560, 290, -10, 1.25), (870, 100, 48, 1.05), (870, 480, -42, 0.95), (180, 520, 12, 0.9)]
    # soft shadows for depth
    for x, y, angle, scale in positions:
        shadow = Image.new("RGBA", (int(620 * scale), int(620 * scale)), (0, 0, 0, 0))
        mask = leaf.resize((int(620 * scale), int(620 * scale)), Image.Resampling.LANCZOS).point(lambda v: int(v * 0.38))
        shadow.putalpha(mask)
        shadow = shadow.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
        shadow = shadow.filter(ImageFilter.GaussianBlur(18))
        base.alpha_composite(shadow, (x + 22, y + 26))
    for i, (x, y, angle, scale) in enumerate(positions):
        tint = tints[i % len(tints)]
        colored = Image.new("RGBA", leaf.size, tint + (0,))
        colored.putalpha(leaf.point(lambda v: int(v * 0.92)))
        colored = colored.resize((int(620 * scale), int(620 * scale)), Image.Resampling.LANCZOS)
        colored = colored.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
        base.alpha_composite(colored, (x, y))
    # warm light rays
    rays = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(rays)
    for i in range(8):
        x = 760 + i * 90
        d.polygon([(x, 0), (x + 48, 0), (x + 330, h), (x + 160, h)], fill=(232, 242, 174, 16))
    rays = rays.filter(ImageFilter.GaussianBlur(22))
    base = Image.alpha_composite(base, rays)
    save_jpeg(np.asarray(base.convert("RGB"), np.float32), SAMPLES / "创作" / "植物脉络.jpg")


def make_transparency():
    w, h = 1200, 900
    base = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    for i, (x, y, r, color) in enumerate([
        (400, 390, 240, (239, 179, 103)), (630, 460, 270, (111, 207, 190)),
        (790, 350, 180, (200, 104, 126)), (530, 600, 200, (93, 133, 219)),
    ]):
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        ld.ellipse((x - r, y - r, x + r, y + r), fill=color + (120,))
        layer = layer.filter(ImageFilter.GaussianBlur(38))
        base = Image.alpha_composite(base, layer)
    # crisp overlapping rings
    d = ImageDraw.Draw(base)
    for x, y, r, c in [(400, 390, 190, (255, 210, 155, 160)), (650, 450, 220, (135, 233, 213, 145)), (790, 350, 140, (255, 158, 184, 135))]:
        d.ellipse((x - r, y - r, x + r, y + r), outline=c, width=6)
    # star dust
    for _ in range(120):
        x = int(rng.integers(60, w - 60)); y = int(rng.integers(60, h - 60))
        r = int(rng.integers(1, 4))
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, int(rng.integers(30, 130))))
    base.save(SAMPLES / "创作" / "透明图层示例.png", "PNG", optimize=True)


def make_portrait():
    w, h = 1080, 1350
    arr = vertical_gradient(w, h, [(0, (26, 27, 33)), (0.45, (83, 60, 52)), (0.7, (157, 103, 71)), (1.0, (30, 22, 23))])
    arr = add_glow(arr, w * 0.74, h * 0.35, 340, (226, 162, 105), 0.75)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
    silhouette = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(silhouette)
    # neck / shoulders
    d.polygon([(250, 1350), (330, 960), (450, 870), (610, 850), (750, 920), (820, 1350)], fill=(19, 16, 18, 255))
    # head / profile
    d.ellipse((385, 330, 735, 800), fill=(21, 18, 20, 255))
    d.polygon([(650, 380), (760, 470), (742, 630), (690, 710), (720, 800), (620, 820), (670, 650)], fill=(21, 18, 20, 255))
    # hair mass
    d.ellipse((360, 270, 720, 690), fill=(15, 13, 15, 255))
    d.polygon([(390, 370), (470, 260), (650, 260), (700, 350), (620, 330), (500, 350)], fill=(15, 13, 15, 255))
    # rim light: blurred bright mask shifted
    rim = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rd.ellipse((460, 320, 748, 805), outline=(255, 190, 120, 220), width=9)
    rd.polygon([(730, 860), (800, 1350), (700, 1350), (640, 900)], fill=(255, 175, 110, 170))
    rim = rim.filter(ImageFilter.GaussianBlur(15))
    img = Image.alpha_composite(img, silhouette)
    img = Image.alpha_composite(img, rim)
    # dust / bokeh
    bokeh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bokeh)
    for _ in range(24):
        x, y = int(rng.integers(0, w)), int(rng.integers(0, h * 0.8))
        r = int(rng.integers(2, 13))
        bd.ellipse((x - r, y - r, x + r, y + r), fill=(255, 220, 170, int(rng.integers(20, 65))))
    bokeh = bokeh.filter(ImageFilter.GaussianBlur(3))
    img = Image.alpha_composite(img, bokeh)
    save_jpeg(np.asarray(img.convert("RGB"), np.float32), SAMPLES / "旧胶片肖像.jpg")


def make_aurora():
    w, h = 1600, 900
    arr = vertical_gradient(w, h, [(0, (4, 10, 22)), (0.55, (8, 24, 35)), (1, (3, 8, 14))])
    stars = Image.new("RGB", (w, h), (0, 0, 0))
    d = ImageDraw.Draw(stars)
    for _ in range(550):
        x, y = int(rng.integers(0, w)), int(rng.integers(0, int(h * 0.7)))
        b = int(rng.integers(60, 255))
        d.point((x, y), fill=(b, b, max(40, b - 30)))
    arr += np.asarray(stars, np.float32)
    # aurora ribbons as blurred sine strips
    x = np.arange(w)
    for band, (color, base, amp, freq, thick) in enumerate([
        ((45, 245, 170), 260, 85, 0.006, 55),
        ((85, 140, 255), 320, 120, 0.004, 90),
        ((190, 95, 230), 220, 65, 0.008, 40),
    ]):
        layer = Image.new("L", (w, h), 0)
        ld = ImageDraw.Draw(layer)
        for i in range(thick):
            alpha = int(110 * (1 - i / thick))
            pts = []
            for xx in range(0, w, 12):
                yy = base + amp * math.sin(xx * freq + band * 1.8) + 45 * math.sin(xx * 0.017 + band)
                pts.append((xx, yy + i * 1.4))
            ld.line(pts, fill=alpha, width=3)
        layer = layer.filter(ImageFilter.GaussianBlur(16))
        mask = np.asarray(layer, np.float32)[..., None] / 255
        arr = arr * (1 - mask * 0.55) + np.array(color) * mask * 0.55
    # horizon glow
    arr = add_glow(arr, w * 0.5, h * 0.72, 380, (35, 85, 90), 0.5)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    # silhouettes
    d = ImageDraw.Draw(img)
    d.polygon([(0, 790), (160, 700), (300, 745), (460, 675), (640, 760), (900, 700), (1120, 745), (1400, 680), (1600, 765), (1600, 900), (0, 900)], fill=(5, 12, 16))
    img.save(SAMPLES / "极光渐变.webp", "WEBP", quality=88, method=4)


def make_gif():
    w, h = 720, 540
    frames = []
    stars = [(int(rng.integers(10, w - 10)), int(rng.integers(10, int(h * 0.74))), rng.uniform(0, 6.28), rng.uniform(0.4, 1.4)) for _ in range(150)]
    for f in range(36):
        t = f / 36
        arr = vertical_gradient(w, h, [(0, (9, 16, 35)), (0.55, (28, 45, 72)), (0.75, (115, 92, 94)), (1, (16, 21, 26))])
        arr = add_glow(arr, w * 0.74, h * 0.28, 150, (91, 124, 170), 0.55)
        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        d = ImageDraw.Draw(img)
        # moon
        d.ellipse((w * 0.69, h * 0.19, w * 0.79, h * 0.31), fill=(231, 230, 209))
        d.ellipse((w * 0.71, h * 0.20, w * 0.80, h * 0.30), fill=(17, 25, 43))
        for x, y, phase, speed in stars:
            alpha = int(110 + 120 * (0.5 + 0.5 * math.sin(t * math.pi * 2 * speed + phase)))
            r = 1 if alpha < 190 else 2
            d.ellipse((x - r, y - r, x + r, y + r), fill=(alpha, alpha, min(255, alpha + 18)))
        # shooting star
        progress = (t * 1.5) % 1
        sx = int(90 + progress * 460)
        sy = int(130 + progress * 150)
        for k in range(18):
            a = int(220 * (1 - k / 18))
            d.line((sx - k * 6, sy - k * 2, sx - k * 6 - 4, sy - k * 2 - 1), fill=(a, a, min(255, a + 20)), width=1)
        # horizon mountains
        d.polygon([(0, 390), (130, 330), (250, 372), (390, 310), (540, 360), (650, 320), (720, 350), (720, 540), (0, 540)], fill=(8, 14, 21))
        # small cabin light
        d.rectangle((480, 405, 500, 427), fill=(24, 26, 26))
        d.rectangle((486, 411, 494, 419), fill=(244, 183, 92))
        frames.append(img.convert("P", palette=Image.Palette.ADAPTIVE, colors=128))
    frames[0].save(SAMPLES / "星夜动画.gif", save_all=True, append_images=frames[1:], duration=90, loop=0, optimize=True, disposal=2)


def make_svg():
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#101a2e"/><stop offset=".55" stop-color="#56485a"/><stop offset=".72" stop-color="#e9a76f"/><stop offset="1" stop-color="#17252b"/></linearGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0c8"/><stop offset="1" stop-color="#e28d46"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="#ffd69b" stop-opacity=".7"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="18"/></filter>
  </defs>
  <rect width="800" height="600" fill="url(#sky)"/>
  <circle cx="590" cy="330" r="150" fill="url(#glow)" filter="url(#blur)"/>
  <circle cx="590" cy="330" r="62" fill="url(#sun)"/>
  <path d="M0 380 L120 300 L215 350 L330 270 L450 360 L560 310 L700 380 L800 330 L800 600 L0 600 Z" fill="#3d4550" opacity=".75"/>
  <path d="M0 420 L130 355 L260 410 L400 330 L520 405 L650 350 L800 415 L800 600 L0 600 Z" fill="#242d34"/>
  <path d="M0 490 L150 430 L300 480 L440 420 L580 480 L700 440 L800 470 L800 600 L0 600 Z" fill="#111a1e"/>
  <g fill="#ffe2af" opacity=".65">
    <circle cx="150" cy="120" r="2"/><circle cx="260" cy="80" r="1.5"/><circle cx="380" cy="150" r="2"/>
    <circle cx="480" cy="90" r="1.4"/><circle cx="680" cy="140" r="2.2"/><circle cx="720" cy="70" r="1.3"/>
  </g>
  <g fill="none" stroke="#f6d29d" stroke-width="2" opacity=".55">
    <path d="M330 455 q40 -12 80 0 q40 -8 80 0"/><path d="M390 485 q55 -14 110 0"/>
  </g>
  <text x="56" y="548" font-family="Segoe UI, sans-serif" font-size="22" fill="#f3dcc0" opacity=".75" letter-spacing="6">LUMISHELF</text>
</svg>
"""
    (SAMPLES / "创作" / "矢量插画.svg").write_text(svg, encoding="utf-8")


def frames_ocean(duration=8, fps=30, w=1280, h=720):
    for i in range(duration * fps):
        t = i / (duration * fps)
        arr = vertical_gradient(w, h, [
            (0.0, (15 + 10 * t, 26, 51)), (0.35, (80 + 50 * t, 61, 79)),
            (0.55, (216, 120 + 52 * t, 81)), (0.6, (252, 190, 126)),
            (0.61, (38, 53, 64)), (1.0, (7, 20, 31)),
        ])
        sun_y = h * (0.47 + 0.05 * t)
        arr = add_glow(arr, w * 0.62, sun_y, 230, (255, 177, 105), 0.9)
        yy, xx = np.mgrid[0:h, 0:w]
        dist = np.sqrt((xx - w * 0.62) ** 2 + (yy - sun_y) ** 2)
        disc = np.clip(1 - dist / 34, 0, 1)[..., None]
        arr = arr * (1 - disc) + np.array([255, 229, 182]) * disc
        # water shimmer bands
        for row in range(int(h * 0.61), h):
            depth = (row - h * 0.61) / (h * 0.39)
            phase = t * 2 * math.pi
            cx = w * 0.62 + math.sin(row / 14 + phase * 2) * (15 + 150 * depth)
            width = 6 + 80 * depth
            pulse = 0.55 + 0.45 * math.sin(row / 7 + phase * 4 + depth * 10)
            line = np.exp(-((np.arange(w) - cx) / width) ** 2) * pulse
            arr[row] += line[:, None] * np.array([255, 173, 111]) * 0.75
        # subtle waves near bottom
        for row in range(int(h * 0.75), h, 3):
            line = np.exp(-((np.arange(w) - (w * 0.5 + 180 * math.sin(row / 40 + t * 6))) / 160) ** 2)
            arr[row] += line[:, None] * np.array([24, 34, 42]) * 0.35
        # birds
        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        d = ImageDraw.Draw(img)
        for k in range(3):
            bx = 260 + k * 45 + 40 * math.sin(t * 4 + k)
            by = 180 + k * 18 + 8 * math.sin(t * 4 + k * 2)
            d.arc((bx - 10, by - 5, bx, by + 5), 200, 340, fill=(29, 35, 43), width=2)
            d.arc((bx, by - 5, bx + 10, by + 5), 200, 340, fill=(29, 35, 43), width=2)
        yield np.asarray(img)[:, :, ::-1].copy()  # BGR


def run_ffmpeg(cmd):
    print(" ".join(str(c) for c in cmd[:14]), "...")
    subprocess.run(cmd, check=True)


def make_video(name, frames, duration, fps=30, w=1280, h=720, audio=True):
    silent = SAMPLES / "视频" / f".{name}.silent.mp4"
    final = SAMPLES / "视频" / f"{name}.mp4"
    cmd = [
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "21",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(silent),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    for frame in frames:
        proc.stdin.write(frame.tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError("ffmpeg video encoding failed")
    if not audio:
        silent.replace(final)
        return
    # soft ambient chord for a more realistic demo
    sr = 44100
    n = int(duration * sr)
    tt = np.arange(n) / sr
    chord = (0.055 * np.sin(2 * np.pi * 196 * tt) + 0.035 * np.sin(2 * np.pi * 246.94 * tt + 0.4)
             + 0.025 * np.sin(2 * np.pi * 293.66 * tt + 1.2) + 0.02 * np.sin(2 * np.pi * 392 * tt + 2.0))
    swell = np.clip(np.minimum(tt / 1.4, (duration - tt) / 1.6), 0, 1) ** 1.4
    chord = chord * swell
    stereo = np.stack([chord, chord * 0.93], axis=1)
    audio_path = SAMPLES / "视频" / f".{name}.wav"
    with wave.open(str(audio_path), "wb") as wav:
        wav.setnchannels(2); wav.setsampwidth(2); wav.setframerate(sr)
        wav.writeframes((stereo * 32767).astype(np.int16).tobytes())
    cmd2 = [
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(silent), "-i", str(audio_path),
        "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest",
        "-movflags", "+faststart", str(final),
    ]
    run_ffmpeg(cmd2)
    silent.unlink(missing_ok=True)
    audio_path.unlink(missing_ok=True)


def city_frames(duration=6, fps=30, w=1280, h=720):
    for i in range(duration * fps):
        t = i / (duration * fps)
        arr = vertical_gradient(w, h, [(0, (3, 7, 16)), (0.55, (9, 18, 39)), (0.62, (34, 30, 48)), (1, (4, 9, 18))])
        # city fixed silhouettes
        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        d = ImageDraw.Draw(img)
        rng3 = np.random.default_rng(7)
        x = -20
        while x < w:
            bw = int(rng3.integers(30, 100))
            bh = int(rng3.integers(90, 330))
            top = int(h * 0.68) - bh
            d.rectangle((x, top, x + bw, h * 0.68), fill=(5, 10, 19))
            for wy in range(top + 8, int(h * 0.68) - 8, 13):
                for wx in range(x + 6, x + bw - 5, 10):
                    if rng3.random() < 0.22:
                        d.rectangle((wx, wy, wx + 3, wy + 4), fill=(225, 171, 92) if rng3.random() < .75 else (110, 197, 213))
            x += bw + int(rng3.integers(2, 12))
        # moving light trails
        for lane in range(9):
            y = int(h * 0.68 + 8 + lane * 8)
            speed = 300 + lane * 85
            offset = (t * speed + lane * 137) % (w + 300) - 150
            d.line((offset, y, offset + 190, y), fill=(255, 174 + lane * 3, 81, 180), width=2)
        # bokeh
        for _ in range(26):
            bx = int((t * 210 + rng3.integers(0, w)) % w)
            by = int(rng3.integers(int(h * .55), h))
            r = int(rng3.integers(2, 7))
            d.ellipse((bx - r, by - r, bx + r, by + r), fill=(255, 195, 110))
        # reflection
        arr = np.asarray(img, np.float32)
        horizon = int(h * 0.68)
        ref = arr[horizon - 220:horizon][::-1]
        for j in range(min(ref.shape[0], h - horizon)):
            alpha = 0.26 * (1 - j / 220)
            arr[horizon + j] = arr[horizon + j] * (1 - alpha) + ref[j][::-1] * alpha
        arr = np.clip(arr, 0, 255)
        yield arr.astype(np.uint8)[:, :, ::-1].copy()


def main():
    if not FFMPEG:
        raise SystemExit("ffmpeg not found in vendor/")
    print("Generating stills...")
    make_dawn_valley()
    make_coast()
    make_city()
    make_dunes()
    make_botanical()
    make_transparency()
    make_portrait()
    make_aurora()
    make_svg()
    print("Generating GIF...")
    make_gif()
    print("Generating videos...")
    make_video("潮汐与光", frames_ocean(), 8)
    make_video("城市光轨", city_frames(), 6)
    # 4-second unsupported-format demo for the compatibility converter
    run_ffmpeg([
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(SAMPLES / "视频" / "潮汐与光.mp4"), "-t", "4", "-c", "copy",
        str(SAMPLES / "视频" / "兼容转换示例.mkv"),
    ])
    print("Done.")
    for file in sorted(SAMPLES.rglob("*")):
        if file.is_file() and not file.name.startswith("."):
            print(f"  {file.relative_to(SAMPLES)}  {file.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
