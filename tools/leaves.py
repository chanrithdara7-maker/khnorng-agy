"""Draw a small atlas of foliage with masses in shade, opaque chipped edges, sunlit leaf strokes."""

import numpy as np, cv2, math, random
from PIL import Image

R = random.Random(23112)
rnd = R.random
between = R.uniform


def poly(pts, c):
    cv2.fillConvexPoly(paint, np.int32(pts), tuple(int(t) for t in c))


def leaf(x, y, w, h, a, c):
    dx, dy = math.cos(a) * w, math.sin(a) * w
    rx, ry = -math.sin(a) * h, math.cos(a) * h
    poly(
        [
            (x - dx, y - dy),
            (x + rx, y + ry),
            (x + dx, y + dy),
            (x - dx * 0.22 - rx, y - dy * 0.22 - ry),
        ],
        c,
    )


def color(value):
    sig = np.clip(value, 0, 1)
    palette = [
        (11, 16, 48, 255),
        (13, 37, 64, 255),
        (19, 65, 77, 255),
        (33, 98, 87, 255),
        (68, 138, 88, 255),
        (164, 171, 70, 255),
        (241, 190, 90, 255),
        (255, 230, 132, 255),
    ]
    v = max(0, min(6.999, sig * 7.0))
    k = int(v)
    f = v - k
    return tuple(a + (b - a) * f for a, b in zip(palette[k], palette[k + 1]))


def bough(x, y, dx, dy, r, length, depth):
    tips = []
    for i in range(length):
        x2 = x + dx
        y2 = y + dy
        r2 = r * 0.84
        poly([(x - r, y), (x + r, y), (x2 + r2, y2), (x2 - r2, y2)], (43, 30, 54, 255))
        poly(
            [(x + r * 0.48, y), (x + r, y), (x2 + r2, y2), (x2 + r2 * 0.67, y2)],
            (123, 70, 70, 255),
        )
        x, y, r = x2, y2, r2
        dx += between(-4, 4)
        if i >= 1 and depth >= 0:
            vx = between(7, 25) * (-1 if i % 2 else 1)
            tips += bough(
                x,
                y,
                vx * (0.62 if depth == 0 else 1),
                dy * between(0.51, 0.82),
                r2 * 0.49,
                4,
                depth - 1,
            )
    if depth <= 0:
        tips.append((x, y, rnd()))
    return tips


def canopy(x, y, k, scale):
    # Make clusters of different scales, with individual brush marks.
    val = between(-0.029, 0.09) + (270 - y) * 0.00063
    for j in range(19):
        a = between(0, math.pi * 2)
        r = math.sqrt(rnd())
        cx = x + r * 46 * scale * math.cos(a)
        cy = y + r * 37 * scale * math.sin(a)
        light = k * 0.18 + val + (0.08 if j > 13 else -0.025) + 0.12 * (y - cy) / 29
        if cx < 40 or cx > 472 or cy < 38:
            continue
        for i in range(41):
            b = between(0, math.pi * 2)
            R2 = math.sqrt(rnd())
            tx = cx + R2 * 26 * scale * math.cos(b)
            ty = cy + R2 * 19 * scale * math.sin(b)
            brightness = (
                light
                + between(0, 0.17)
                + (0.14 if i > 34 else 0)
                + (cy - ty) / 140
                + (tx - cx) / 410
            )
            if tx < 12 or tx > 500 or ty < 10:
                continue
            leaf(
                tx,
                ty,
                scale * between(3, 11),
                scale * between(1, 5),
                between(-1.3, 0.35),
                color(brightness),
            )
        if j > 12:
            for i in range(14):
                tx = cx + between(-23, 24) * scale
                ty = cy + between(-24, -7) * scale
                leaf(
                    tx,
                    ty,
                    between(3, 8) * scale,
                    between(1, 3) * scale,
                    between(-1.2, 0.31),
                    color(light + between(0.16, 0.39)),
                )


atlas = np.zeros((1024, 2048, 4), np.uint8)
for k in range(8):
    paint = np.zeros((512, 512, 4), np.uint8)
    if k < 6:
        tips = bough(
            256, 514, between(-7, 7), between(-35, -31), between(14, 20), 10, 1
        )
        tips = sorted(tips, key=lambda p: p[2])
        for x, y, l in tips:
            x = 256 + (x - 256) * (1.13 if k % 2 else 0.92)
            y += 1
            if y > 371 or y < 4 or x < 31 or x > 483:
                continue
            canopy(x, y, l, between(0.54, 1.16))
    else:
        for i in range(49):
            a = rnd() * math.pi * 2
            r = math.sqrt(rnd())
            canopy(
                256 + 157 * math.sin(a) * r,
                265 + 157 * math.cos(a) * r,
                rnd(),
                between(0.8, 1.36),
            )
    # alpha bleed guard
    paint[:4, :, :] = 0
    paint[:, :4, :] = 0
    paint[:, -4:, :] = 0
    atlas[(k // 4) * 512 : (k // 4 + 1) * 512, (k % 4) * 512 : (k % 4 + 1) * 512] = (
        paint
    )
Image.fromarray(atlas).save("assets/trees.png", optimize=True)
