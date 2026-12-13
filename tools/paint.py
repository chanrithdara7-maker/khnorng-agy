"""Bake periodic fields for brush marks and paper. No external images."""

import numpy as np, cv2
from PIL import Image
from scipy.ndimage import gaussian_filter

rng = np.random.default_rng(222)
N = 1536


def fbm(sizes, fall=0.66):
    b = np.zeros((N, N), np.float32)
    for i, s in enumerate(sizes):
        if not isinstance(s, tuple):
            s = (s, s)
        u = rng.normal(size=(s[1], s[0])).astype(np.float32)
        v = np.arange(N, dtype=np.float32) / N
        b += (
            cv2.remap(
                u,
                *np.meshgrid(v * s[0], v * s[1]),
                cv2.INTER_CUBIC,
                borderMode=cv2.BORDER_WRAP
            )
            * fall**i
        )
    return (b - b.mean()) / b.std()


def marks():
    a = np.zeros((N, N), np.float32)
    for i in range(24000):
        x = rng.integers(N)
        y = rng.integers(N)
        j = rng.normal(0, 0.62)
        l = rng.uniform(3, 23)
        dx = int(l * j)
        dy = -int(l)
        w = rng.integers(1, 5)
        v = rng.normal()
        for tx in (0, -N if x + dx >= N - 4 else N if x + dx < 4 else 0):
            for ty in (0, N if y + dy <= 2 else 0):
                cv2.fillConvexPoly(
                    a,
                    np.array(
                        [
                            [x + tx - w, y + ty],
                            [x + tx + w, y + ty],
                            [x + tx + dx, y + ty + dy],
                        ],
                        np.int32,
                    ),
                    v,
                )
    a = gaussian_filter(a, 0.55, mode="wrap")
    return a / a.std()


A = fbm([4, 9, 16, 32, 64, 127, 250, 512, 1024], 0.76)
B = fbm([(15, 36), (32, 64), (72, 144), (144, 288), (256, 512), (512, 1024)], 0.80)
C = marks() * 0.56 + fbm([90, 210, 520, 875, 1536], 0.9) * 0.66
out = np.stack([A, B, C], -1) * 39 + 128
Image.fromarray(np.uint8(np.clip(out, 0, 255))).save(
    "assets/brush.jpg", quality=95, subsampling=0
)
# Soft mist field in a rectangular billboard. Luma becomes alpha.
Y, X = np.mgrid[-1:1:768j, -1:1:1536j].astype(np.float32)
E = np.clip((1 - X * X - Y * Y) * 1.4, 0, 1) ** 1.8
W = (0.65 + 0.22 * A[:768] + B[:768] * 0.089) * E
W = np.clip(W, 0, 1)
Image.fromarray(np.uint8(255 * W)).save("assets/mist.jpg", quality=94)
