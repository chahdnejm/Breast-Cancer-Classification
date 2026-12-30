import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

out_dir = Path(__file__).resolve().parent.parent / "public" / "sample-images"
out_dir.mkdir(parents=True, exist_ok=True)


def make_polygon(cx, cy, r, irregularity, lobes, phase, sx=1.0, sy=1.0, n=48):
    pts = []
    for i in range(n):
        a = (i / n) * math.tau
        mod = (
            1.0
            + irregularity * 0.65 * math.sin(lobes * a + phase)
            + irregularity * 0.35 * math.cos((lobes + 2) * a - phase * 1.4)
            + irregularity * 0.20 * math.sin((lobes + 5) * a + phase * 0.7)
        )
        pts.append((cx + math.cos(a) * r * mod * sx, cy + math.sin(a) * r * mod * sy))
    return pts


def generate_he_sample(filename, seed, count, r_range, irreg_range, dark_texture_var, bg_rgb=(245, 214, 226)):
    rng = random.Random(seed)
    w, h = 520, 440
    img = Image.new("RGB", (w, h), bg_rgb)
    draw = ImageDraw.Draw(img)

    # Soft pink eosin background mottling
    for _ in range(90):
        bx = rng.randint(0, w)
        by = rng.randint(0, h)
        br = rng.randint(25, 70)
        c = (
            max(0, min(255, bg_rgb[0] + rng.randint(-12, 8))),
            max(0, min(255, bg_rgb[1] + rng.randint(-14, 8))),
            max(0, min(255, bg_rgb[2] + rng.randint(-12, 8))),
        )
        draw.ellipse([bx - br, by - br, bx + br, by + br], fill=c)

    placed = []
    attempts = 0
    while len(placed) < count and attempts < 1800:
        attempts += 1
        r = rng.uniform(*r_range)
        cx = rng.uniform(r + 14, w - r - 14)
        cy = rng.uniform(r + 14, h - r - 14)
        if any(math.hypot(cx - px, cy - py) < (r + pr) * 1.22 for px, py, pr in placed):
            continue
        placed.append((cx, cy, r))

        irreg = rng.uniform(*irreg_range)
        lobes = rng.randint(3, 6)
        phase = rng.uniform(0, math.tau)
        sx = rng.uniform(0.92, 1.08) if irreg < 0.08 else rng.uniform(0.78, 1.22)
        sy = rng.uniform(0.92, 1.08) if irreg < 0.08 else rng.uniform(0.78, 1.22)

        poly = make_polygon(cx, cy, r, irreg, lobes, phase, sx, sy)
        fill = (
            rng.randint(86, 118),
            rng.randint(46, 74),
            rng.randint(128, 162),
        )
        draw.polygon(poly, fill=fill)

        # Internal chromatin texture / nucleoli
        n_dots = rng.randint(4, 12)
        for _ in range(n_dots):
            da = rng.uniform(0, math.tau)
            dd = rng.uniform(0, r * 0.55)
            dr = rng.uniform(1.5, max(2.2, r * 0.14))
            delta = rng.randint(-dark_texture_var, dark_texture_var // 2)
            dc = (
                max(20, min(200, fill[0] + delta)),
                max(15, min(180, fill[1] + delta)),
                max(30, min(220, fill[2] + delta)),
            )
            dx = cx + math.cos(da) * dd
            dy = cy + math.sin(da) * dd
            draw.ellipse([dx - dr, dy - dr, dx + dr, dy + dr], fill=dc)

    img = img.filter(ImageFilter.GaussianBlur(radius=0.55))
    img.save(out_dir / filename)
    print(f"Saved {filename}: {len(placed)} nuclei")


def generate_fluorescence_sample(filename, seed=99):
    rng = random.Random(seed)
    w, h = 520, 440
    img = Image.new("RGB", (w, h), (10, 14, 24))
    draw = ImageDraw.Draw(img)
    placed = []
    attempts = 0
    while len(placed) < 28 and attempts < 1200:
        attempts += 1
        r = rng.uniform(10.5, 13.8)
        cx = rng.uniform(r + 14, w - r - 14)
        cy = rng.uniform(r + 14, h - r - 14)
        if any(math.hypot(cx - px, cy - py) < (r + pr) * 1.25 for px, py, pr in placed):
            continue
        placed.append((cx, cy, r))
        poly = make_polygon(cx, cy, r, rng.uniform(0.015, 0.045), 3, rng.uniform(0, math.tau))
        draw.polygon(poly, fill=(105, 195, 245))
    img = img.filter(ImageFilter.GaussianBlur(radius=0.7))
    img.save(out_dir / filename)
    print(f"Saved {filename}: {len(placed)} nuclei")


# Benign: smaller (~11-13px radius), rounder, low irregularity, uniform texture
generate_he_sample(
    "benign_nuclei_demo.png",
    seed=12,
    count=34,
    r_range=(10.5, 13.5),
    irreg_range=(0.01, 0.045),
    dark_texture_var=18,
)

# Malignant: larger (~17-24px radius), irregular/concave, high chromatin texture variation
generate_he_sample(
    "malignant_nuclei_demo.png",
    seed=47,
    count=16,
    r_range=(16.5, 24.5),
    irreg_range=(0.14, 0.28),
    dark_texture_var=48,
)

generate_fluorescence_sample("fluorescence_benign_demo.png", seed=99)
