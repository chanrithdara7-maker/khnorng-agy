"""
Above the grass | an original 108 BPM score for Hanuman.
All sounds are synthesized here, including the air, insects, foliage and impact Foley.
"""

import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io.wavfile import write

S = 48000
D = 30.0
N = round(D * S)
R = np.random.default_rng(727776)
pi = np.pi
tau = 2 * pi


def timeline(length):
    return np.arange(round(length * S)) / S


def white(n):
    return R.normal(0, 1, n)


def unit(x):
    return x / (np.std(x) + 1e-10)


def peak(x):
    return x / (np.max(np.abs(x)) + 1e-10)


def env(t, knots):
    return np.interp(t, [x for x, y in knots], [y for x, y in knots])


def A(t, a=0.007):
    return 1.0 - np.exp(-t / a)


def sine(f, t, phase=0):
    return np.sin(tau * f * t + phase)


def bend(f):
    return np.sin(tau * np.cumsum(f) / S)


def pitch(m):
    return 440 * 2 ** ((m - 69) / 12)


def filt(x, lo, hi, order=2):
    b = butter(order, [lo, hi], btype="bandpass", fs=S, output="sos")
    return sosfilt(b, x, axis=-1)


def whoosh(n, lo=110, hi=2300, order=2):
    return unit(filt(white(n), lo, hi, order))


def side(x, p):
    return np.vstack([x * np.sqrt(1 - p), x * np.sqrt(1 + p)]) * 0.81


def gauss(t, mid, w):
    return np.exp(-(((t - mid) / w) ** 2))


drums, space, keys, pads, air, fx, bass, room = [np.zeros((2, N)) for _ in range(8)]


def add(dst, t0, y, gain=1.0, pan=0.0, send=0.0):
    i = round(S * t0)
    start = max(0, -i)
    end = min(y.shape[-1], N - i)
    if end <= start:
        return
    if y.ndim == 1:
        y = side(y, pan)
    cropped = y[:, start:end] * gain
    dst[:, i + start : i + end] += cropped
    if send > 0:
        room[:, i + start : i + end] += cropped * send


def wood(m, strength=1):
    # Cross-grain inharmonic partials and a soft leather impact
    freq = pitch(m + 0.036 * R.normal())
    t = timeline(0.89)
    d = np.clip((440 / freq) ** 0.38, 0.48, 1.54)
    partials = [
        (1, 0.96, 0.184),
        (3.06, 0.39, 0.076),
        (5.12, 0.19, 0.033),
        (6.48, 0.051, 0.022),
        (9.11, 0.061, 0.014),
    ]
    y = sum(
        sine(freq * r, t, phase=0.30 + R.random() * 0.8) * v * np.exp(-t / (dec * d))
        for r, v, dec in partials
        if r * freq < 17200
    )
    y += 0.21 * whoosh(len(t), 1280, 6300) * np.exp(-210 * t)
    y += 0.37 * sine(freq * 0.502, t) * np.exp(-14 * t)
    return y * A(t, 0.0017) * strength


def bronze(m, length=2.6):
    t = timeline(length)
    f = pitch(m)
    y = 0
    for n, (k, a, d) in enumerate(
        [
            (1, 0.94, 0.73),
            (1.007, 0.45, 0.63),
            (1.54, 0.32, 0.46),
            (2.04, 0.21, 0.48),
            (2.66, 0.132, 0.28),
            (3.095, 0.18, 0.34),
            (4.15, 0.063, 0.28),
            (4.73, 0.073, 0.146),
            (7.91, 0.046, 0.064),
        ]
    ):
        fr = f * k
        y += (
            a
            * np.sin(tau * fr * (t + 0.0014 * (1 - np.exp(-t * 7))) + R.uniform(0, pi))
            * np.exp(-t / (d * length * 0.43))
        )
    y += 0.115 * whoosh(len(t), 2500, 7300) * np.exp(-96 * t)
    return y * A(t, 0.0027)


def hit(f=61, hollow=0):
    t = timeline(1.3)
    p = tau * f * (t + 0.017 * (1 - np.exp(-72 * t)) + 0.006 * (1 - np.exp(-19 * t)))
    y = np.sin(p) * np.exp(-(6.1 + hollow * 3) * t) + 0.33 * np.sin(
        2.01 * p + 0.45
    ) * np.exp(-17 * t)
    y += 0.21 * np.sin(3.16 * p + 0.5) * np.exp(-17 * t)
    y += 0.11 * whoosh(len(t), 150, 1100) * np.exp(-47 * t) + 0.146 * whoosh(
        len(t), 2700, 9200
    ) * np.exp(-185 * t)
    return np.tanh(1.07 * y * A(t, 0.0009))


def drum(f, strength=1):
    t = timeline(0.75)
    phase = tau * f * (t + 0.005 * (1 - np.exp(-t / 0.015)))
    y = np.sin(phase) * np.exp(-12 * t)
    y += 0.66 * np.sin(1.52 * phase) * np.exp(-21 * t) + 0.32 * np.sin(
        2.07 * phase
    ) * np.exp(-31 * t)
    y += 0.28 * whoosh(len(t), 640, 3900) * np.exp(-72 * t) + 0.18 * whoosh(
        len(t), 100, 410
    ) * np.exp(-9 * t)
    return y * A(t, 0.0017) * strength


def clap():
    t = timeline(0.55)
    y = 0.59 * whoosh(len(t), 1130, 7480) * np.exp(-24 * t)
    for at in [0.0, 0.009, 0.016, 0.02]:
        y += 0.32 * whoosh(len(t), 1771, 9400) * gauss(t, at + 0.003, 0.0031)
    y += 0.7 * bend(185 + 70 * np.exp(-t * 77)) * np.exp(-20 * t) + 0.41 * whoosh(
        len(t), 260, 840
    ) * np.exp(-29 * t)
    return y * A(t, 0.0011)


def chime(length):
    t = timeline(length * 5.0)
    y = sum(
        sine(f, t, R.random() * pi) * R.uniform(0.22, 0.53)
        for f in [3742, 4780, 5600, 7910, 8581, 9621, 11041, 12051]
    )
    y = whoosh(len(t), 6130, 15500) * 0.46 + y * 0.28
    return y * np.exp(-t / length) * A(t, 0.0007)


def huge(t0, amount=1):
    t = timeline(2.2)
    y = 0.47 * whoosh(len(t), 42, 134) * np.exp(-3.4 * t) + 0.19 * whoosh(
        len(t), 118, 460
    ) * np.exp(-6.2 * t)
    y += 0.72 * bend(42 + 48 * np.exp(-32 * t)) * np.exp(-4.21 * t)
    y += 0.064 * whoosh(len(t), 1300, 6900) * np.exp(-10 * t)
    add(fx, t0, y * A(t, 0.003), 0.6 * amount, send=0.49)
    add(fx, t0 + 0.004, drum(119), 0.21 * amount, 0, 0.38)
    for i in range(13):
        add(
            fx,
            t0 + 0.004 + R.random() ** 2 * 0.26,
            drum(R.uniform(280, 860)),
            0.022 * amount,
            R.uniform(-0.88, 0.88),
            0.32,
        )


def streak(center, amp, pan, span=0.6, f=420):
    t = timeline(span)
    a = t / span
    motion = env(
        a, [(0, 0), (0.23, 0.24), (0.48, 0.95), (0.545, 1.0), (0.7, 0.36), (1, 0)]
    )
    y = (
        0.49 * whoosh(len(t), f * 0.41, f * 1.12)
        + 0.24 * whoosh(len(t), f * 2.2, f * 6)
        + 0.064 * whoosh(len(t), f * 9, min(f * 19, 15000))
    )
    y += bend(f * 0.59 + f * 0.7 * (1 - a) ** 2) * 0.081
    add(fx, center - span * 0.54, y * motion**2, amp, pan * np.cos(pi * a), 0.23)


def rush(at, d, vol, reverse=False):
    t = timeline(d)
    p = t / d
    envl = np.sin(p * pi * 0.5) ** 3 * (1.0 - np.exp(-(d - t) * 127))
    y = (
        0.55 * whoosh(len(t), 198, 901)
        + 0.41 * whoosh(len(t), 702, 5270)
        + 0.19 * whoosh(len(t), 5200, 13300)
    ) * envl
    if not reverse:
        add(fx, at, y[::-1], vol, 0.13, 0.28)
    else:
        add(fx, at - d, y, vol, -0.1, 0.31)


# Low air, passing rushes of foliage and distant, high whistles
T = timeline(D)
flow = env(
    T,
    [
        (0, 0.37),
        (1.18, 0.51),
        (1.55, 0.13),
        (2.2, 0.63),
        (3.3, 0.59),
        (5.71, 1.43),
        (6.84, 1.52),
        (8.6, 1.21),
        (9.54, 1.5),
        (10.9, 0.64),
        (12.04, 0.39),
        (14.28, 0.52),
        (15.37, 0.86),
        (16.7, 1.06),
        (17.5, 1.47),
        (20.17, 1.32),
        (21.68, 0.72),
        (23.2, 0.57),
        (24.47, 0.93),
        (25.02, 0.29),
        (26.13, 0.55),
        (28.2, 1.33),
        (28.43, 0.18),
        (29.96, 0.31),
    ],
)
for ch in [0, 1]:
    slow = np.interp(
        T,
        np.arange(0, D + 0.5, 0.2),
        R.uniform(0.78, 1.2, len(np.arange(0, D + 0.5, 0.2))),
    )
    w = (
        whoosh(N, 39, 148) * 0.043
        + whoosh(N, 142, 481) * 0.039
        + whoosh(N, 279, 1284) * 0.017
    )
    w += whoosh(N, 1133, 4790) * 0.011 * flow + whoosh(N, 4413, 11800) * 0.003
    air[ch] += slow * w * flow
for t0, f, amp, pan in [
    (0.02, 1760, 0.012, -0.6),
    (0.148, 2330, 0.015, -0.22),
    (0.31, 2010, 0.008, -0.3),
    (0.78, 1900, 0.006, 0.51),
    (11.4, 1930, 0.011, -0.69),
    (11.47, 2870, 0.007, 0.44),
    (23.87, 1820, 0.007, 0.42),
    (24.12, 2020, 0.009, 0.26),
    (29.05, 1620, 0.011, -0.34),
    (29.18, 1990, 0.016, -0.5),
]:
    t = timeline(0.23)
    fr = f * (1 + 0.116 * sine(5, t) + 0.033 * sine(32, t))
    add(air, t0, bend(fr) * gauss(t, 0.054, 0.037), amp, pan, 0.62)
for co in [
    (1.64, 0.27, -0.36, 0.62, 210),
    (2.51, 0.12, 0.56, 0.32, 780),
    (3.17, 0.14, -0.43, 0.46, 379),
    (4.56, 0.09, 0.28, 0.95, 610),
    (6.82, 0.24, 0.86, 0.69, 357),
    (7.19, 0.18, -0.75, 0.43, 676),
    (7.54, 0.22, 0.71, 0.39, 422),
    (8.21, 0.15, -0.84, 0.36, 304),
    (8.96, 0.21, -0.96, 0.48, 477),
    (10.17, 0.19, 0.86, 0.88, 337),
    (12.16, 0.11, -0.85, 1.24, 481),
    (14.41, 0.11, 0.73, 1.69, 436),
    (15.64, 0.21, -0.71, 0.63, 449),
    (16.05, 0.15, 0.61, 0.49, 500),
    (17.45, 0.22, 0.92, 0.35, 561),
    (18.23, 0.17, -0.77, 0.51, 479),
    (18.85, 0.19, 0.79, 0.56, 271),
    (19.39, 0.17, 0.71, 0.49, 420),
    (19.79, 0.15, -0.82, 0.58, 496),
    (20.41, 0.2, 0.64, 0.63, 374),
    (21.83, 0.17, -0.76, 0.91, 477),
    (23.87, 0.12, -0.71, 0.82, 302),
    (25.16, 0.17, 0.74, 0.41, 441),
    (25.75, 0.18, -0.56, 0.42, 528),
    (27.51, 0.13, 0.47, 1.1, 291),
    (28.24, 0.19, 0.37, 0.65, 340),
]:
    streak(*co)
for t0, k in [
    (1.573, 1.04),
    (6.89, 0.58),
    (10.05, 0.42),
    (17.25, 0.52),
    (24.18, 0.51),
    (28.266, 1.24),
]:
    huge(t0, k)
    rush(t0, 0.94, 0.137 * k, True)
    rush(t0, 0.48, 0.246 * k)
for t0 in [1.603, 28.34]:
    for i in range(22):
        add(
            fx,
            t0 + R.uniform(0, 0.43),
            chime(R.uniform(0.009, 0.027)),
            0.029,
            R.uniform(-0.77, 0.77),
            0.14,
        )
# Twelve measures in D. The last downbeat coincides with contact on the second peak.
B = (28.266 - 1.588) / 48
beat = lambda x: 1.588 + B * x
roots = [38, 34, 36, 38, 41, 36, 34, 38, 36, 34, 41, 36, 38]
chords = [
    [50, 57, 60, 65],
    [46, 53, 57, 62],
    [48, 55, 62, 64],
    [50, 57, 62, 65],
    [53, 60, 65, 69],
    [48, 55, 62, 67],
    [46, 53, 60, 62],
    [50, 57, 60, 65],
    [48, 55, 62, 67],
    [46, 53, 57, 62],
    [53, 60, 65, 69],
    [48, 55, 60, 67],
    [50, 57, 62, 69],
]


def pad(start, chord, d, amp):
    t = timeline(d + 0.75)
    for j, m in enumerate(chord):
        f = pitch(m)
        part = np.zeros(len(t))
        for detune in [-0.061, 0.0, 0.068]:
            p = tau * (
                pitch(m + detune) * t
                + 0.041 * sine(0.95 + 0.12 * j, t)
                + 0.03 * sine(5.34, t)
            ) + R.uniform(0, tau)
            part += sum(np.sin(i * p) / (i**1.49) for i in range(1, 8)) * 0.27
        shape = A(t, 0.31) * np.clip((d + 0.75 - t) / 0.79, 0, 1) ** 1.35
        add(
            pads,
            start - 0.37,
            part * shape,
            amp * (1 - j * 0.08),
            (-1) ** j * 0.48,
            0.43,
        )


def sub(m, length, vol):
    f = pitch(m)
    t = timeline(length)
    tune = f * tau * t - 0.1 * np.exp(-9 * t)
    v = np.sin(tune) + 0.36 * np.sin(2 * tune) + 0.118 * np.sin(3 * tune + 0.18)
    return (
        v * vol * A(t, 0.023) * np.exp(-t * 0.85) * np.clip((length - t) / 0.079, 0, 1)
    )


pad(0.08, [45, 50, 57, 65], 1.51, 0.105)
add(keys, 0.012, bronze(62, 3), 0.121, 0.14, 0.52)
for j, m in enumerate([81, 77, 72, 69]):
    add(keys, 0.504 + j * 0.152, wood(m), 0.102 - 0.013 * j, -0.39 + j * 0.2, 0.46)
for bar in range(13):
    t0 = beat(bar * 4)
    base = roots[bar]
    airy = bar in [4, 5, 10, 11]
    pad(t0, chords[bar], B * 4, 0.111 if airy else 0.092)
    add(
        keys,
        t0 + 0.003,
        bronze(base + 12),
        0.098 if bar % 2 == 0 else 0.051,
        (bar % 3 - 1) * 0.16,
        0.38,
    )
    add(bass, t0 + 0.012, sub(base - 12, B * (3.74 if airy else 1.69), 0.36), 1)
    if bar == 12:
        break
    lift = 0.78 if airy else 1.0
    if bar in [0, 6]:
        lift = 0.86
    if not airy:
        add(bass, t0 + 2.02 * B, sub(base - 12, B * 1.76, 0.24), 1)
    for off in (
        [0.0, 2.47]
        if airy
        else [0.0, 1.74, 2.53] if bar % 2 else [0.0, 1.5, 2.75, 3.49]
    ):
        if bar == 11 and off > 1:
            continue
        add(
            drums,
            t0 + off * B,
            hit(53 + R.uniform(-2, 2)),
            (0.60 if off == 0 else 0.40) * lift,
            0,
            0.102,
        )
    if not airy or bar in [4, 10]:
        add(drums, t0 + 2 * B, clap(), 0.197 * lift, 0.063, 0.24)
        add(drums, t0 + 2 * B, drum(132), 0.25 * lift, 0.041, 0.24)
        add(drums, t0 + 0.75 * B, drum(196), 0.15 * lift, 0.33, 0.24)
        add(drums, t0 + 3.25 * B, drum(151), 0.143 * lift, -0.34, 0.18)
    for i in range(8):
        if bar == 11 and i > 3:
            break
        g = [0.079, 0.06, 0.043, 0.061, 0.072, 0.047, 0.042, 0.062][i] * lift
        at = t0 + i * 0.5 * B + (0.009 if i % 2 else 0)
        add(
            drums, at, chime(0.066 if i in [0, 4] else 0.026), g, (-1) ** i * 0.28, 0.27
        )
    if bar in [1, 3, 6, 8, 9]:
        for i in range(3):
            at = t0 + (3.34 + i * 0.22) * B
            add(
                drums,
                at,
                drum([165, 149, 97][i]),
                0.104 + i * 0.05,
                -0.3 + i * 0.3,
                0.19,
            )
# Carved-wood melody, then a lighter answer one octave up
phrases = [
    [
        (0, 69, 1.0),
        (0.37, 72, 0.59),
        (0.75, 74, 0.86),
        (1.52, 77, 0.91),
        (2.52, 74, 0.88),
        (3.24, 69, 0.66),
        (3.51, 67, 0.51),
    ],
    [
        (0, 65, 1.0),
        (0.5, 69, 0.67),
        (1.25, 67, 0.66),
        (2, 62, 0.98),
        (2.74, 65, 0.68),
        (3.52, 67, 0.67),
    ],
    [
        (0, 67, 0.91),
        (0.49, 72, 0.66),
        (1.75, 74, 0.86),
        (2.26, 72, 0.79),
        (3.02, 67, 0.6),
        (3.48, 65, 0.63),
    ],
    [
        (0, 62, 0.81),
        (0.74, 69, 0.72),
        (1.5, 74, 0.91),
        (2.5, 77, 0.75),
        (2.74, 79, 0.51),
        (3, 81, 0.86),
        (3.5, 84, 0.6),
    ],
    [(0, 81, 1.0), (0.49, 77, 0.6), (1.52, 74, 0.8), (2.74, 72, 0.65), (3.03, 74, 0.7)],
    [(0, 79, 1.0), (0.76, 77, 0.76), (1.51, 72, 0.76), (2.02, 69, 0.69), (3, 67, 0.76)],
    [
        (0, 65, 0.98),
        (0.5, 69, 0.67),
        (0.74, 72, 0.68),
        (1.02, 77, 0.84),
        (2, 74, 0.77),
        (2.76, 72, 0.7),
        (3.5, 69, 0.77),
    ],
    [
        (0, 62, 1.0),
        (0.51, 69, 0.63),
        (0.76, 74, 0.66),
        (1.5, 77, 0.79),
        (2.01, 74, 0.89),
        (2.29, 69, 0.58),
        (3.26, 65, 0.64),
        (3.51, 67, 0.68),
    ],
    [
        (0, 67, 0.87),
        (0.75, 72, 0.81),
        (1.51, 74, 0.91),
        (2.26, 72, 0.56),
        (2.75, 69, 0.58),
        (3.5, 67, 0.8),
    ],
    [
        (0, 65, 0.94),
        (0.5, 69, 0.71),
        (1.01, 72, 0.71),
        (1.5, 74, 0.81),
        (1.75, 77, 0.44),
        (2.5, 81, 0.91),
        (3.03, 79, 0.61),
        (3.51, 77, 0.71),
    ],
    [(0, 81, 0.92), (0.51, 84, 0.73), (1.49, 86, 1.0), (3, 81, 0.66), (3.55, 79, 0.61)],
    [
        (0, 79, 0.91),
        (0.5, 77, 0.68),
        (1.49, 74, 0.86),
        (2.25, 72, 0.57),
        (2.75, 74, 0.61),
        (3, 69, 0.73),
        (3.5, 67, 0.61),
    ],
    [(0, 62, 1.0), (0.29, 69, 0.66), (0.56, 74, 0.82)],
]
for i, phrase in enumerate(phrases):
    for j, (when, m, v) in enumerate(phrase):
        t0 = beat(i * 4 + when) + R.uniform(-0.005, 0.005)
        sound = wood(m)
        add(keys, t0, sound, 0.21 * v, (m - 72) / 31, 0.52)
        add(keys, t0 + B * 0.75, sound, 0.046 * v, -(m - 72) / 19, 0.44)
        if j == 0 or (i in [3, 7, 9] and j % 2 == 0):
            add(keys, t0 + 0.009, wood(m - 12), 0.105 * v, -0.21, 0.34)
        if i in [4, 5, 10, 11, 12] and j in [0, 2]:
            add(keys, t0 + 0.013, bronze(m, 2.08), 0.086 * v, 0.24, 0.59)
# Low horn swells to lift the high arcs.
for t0, m, len0, v in [
    (1.6, 50, 1.66, 0.085),
    (6.89, 43, 1.35, 0.081),
    (10.1, 53, 2.75, 0.091),
    (12.3, 55, 2.4, 0.072),
    (16.28, 50, 1.75, 0.08),
    (20.26, 48, 1.41, 0.062),
    (23.91, 53, 2.21, 0.108),
    (25.92, 55, 1.7, 0.059),
    (28.27, 50, 1.56, 0.117),
]:
    t = timeline(len0)
    f = pitch(m)
    q = tau * f * t - 0.94 * np.exp(-14 * t) + 0.105 * sine(4.73, t)
    y = sum(
        (1.0 / j**1.2) * (sine(f * j, t, 0.22 * j) + np.sin(q * j)) * 0.58
        for j in range(1, 10)
    )
    add(pads, t0, y * A(t, 0.13) * np.clip((len0 - t) / 0.5, 0, 1), v, 0.03, 0.66)
add(keys, 28.264, bronze(50, 3.4), 0.214, 0, 0.61)
# Early reflections and a short dark tail, generated by convolution.
for ch in [0, 1]:
    t = timeline(2.4)
    impulse = (whoosh(len(t), 260, 4900) + whoosh(len(t), 125, 1590)) * 0.4
    impulse *= np.exp(-t * 3.23) * A(t, 0.044)
    impulse[: round(S * 0.029)] = 0
    impulse /= max(1.0, np.sqrt((impulse**2).sum()))
    for sec, level in [(0.047, 0.32), (0.084, 0.21), (0.13, 0.163), (0.214, 0.106)]:
        impulse[round((sec + ch * 0.009) * S)] += level
    space[ch] = fftconvolve(room[ch], impulse)[:N]
# Subtle ducking preserves the impact transients.
pump = np.ones(N)
for i in range(13):
    at = beat(4 * i)
    pump *= 1.0 - 0.23 * gauss(T, at + 0.059, 0.079)
for x in (pads, keys, bass):
    x *= pump
mix = (
    drums * 0.98
    + keys * 1.07
    + pads * 1.07
    + bass * 1.05
    + air
    + fx * 0.91
    + space * 0.62
)
mix = filt(mix, 28, 18500)
gain = 0.42
for j in range(8):
    out = np.tanh(mix * gain)
    ratio = np.sqrt(np.mean(out**2))
    gain *= 0.178 / ratio
out *= 0.93
out *= np.clip(T / 0.022, 0, 1) * np.clip((D - T) / 0.49, 0, 1)
print("stereo peak", np.max(np.abs(out)), "RMS", np.std(out), "gain", gain)
write("assets/score.wav", S, np.int16(np.clip(out.T, -1, 1) * 32767))
