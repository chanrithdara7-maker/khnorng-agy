"""
Boung Soung Above Khnorng Phsar (បួងសួងលើខ្នងផ្សារ) — v2 Studio Master
An original 30-second Cambodian cinematic fusion score for Hanuman at Khnorng Phsar.

Inspired by Vanthan's ASEAN Music Showcase 2021 performance (Boung Soung, Yulsop Yulsong,
Walk With Me) — fusing authentic Cambodian Pinpeat & Mahori acoustic instruments with
contemporary warm sub-bass, live-band percussion pocket, and highland mountain atmosphere.

Instruments synthesized at 48 kHz stereo via physical waveguide, modal & formant DSP:
  - Chapei Dang Veng (ចាប៉ីដងវែង): Block-vectorized Karplus-Strong plucked lute with
    horn-pick comb, bridge buzz, hollow hardwood body formants & authentic Khmer slides
  - Khim (ឃឹម): Paired-course Karplus-Strong hammered dulcimer with bamboo mallet ping
    & shimmering alternating-mallet tremolos (Vanthan's signature instrument!)
  - Roneat Ek (រនាតឯក): Lead Pinpeat bamboo xylophone in octave-doubled strokes & rolls
  - Khloy (ខ្លុយ): Breathy Khmer bamboo duct flute with dynamic harmonic bloom, scoops & vibrato
  - Tro Sau (ទ្រសោ): Bowed 2-string Khmer fiddle with dynamic bow-pressure timbre & coconut formants
  - Kong Vong Thom (គងវង់ធំ): Ceremonial bossed bronze gong circle with beating shimmer
  - Chhing (ឈឹង): Alternating open ("chhing") & closed ("chheup") bronze finger cymbals
  - Skor Thom (ស្គរធំ) & Samphor (សំភោរ): Ceremonial barrel drums & double-headed hand drum
  - Modern Vanthan Fusion Layer: velvety sub-bass/808 glides, crisp backbeat, airy mist pad & wind

Outputs (created exclusively inside ~/khnorng/vanthan_music/):
  - score_vanthan.wav (48 kHz 16-bit stereo, 30.000 s)
  - stems/*.wav       (isolated instrument group stems)
"""

from pathlib import Path
import math
import numpy as np
from scipy.signal import butter, sosfilt, iirpeak, tf2sos, fftconvolve
from scipy.io.wavfile import write

OUT_DIR = Path(__file__).resolve().parent
STEM_DIR = OUT_DIR / "stems"
STEM_DIR.mkdir(parents=True, exist_ok=True)

SR = 48000
DUR = 30.0
N = round(DUR * SR)
TAU = 2.0 * np.pi
RNG = np.random.default_rng(20210913)  # AMS 2021 Vanthan tribute seed

# Exact animation sync anchors from src/path.js & src/dancer.js:
# Launch = 1.588s (Bar 0, Beat 0), Touchdown = 28.266s (Bar 10, Beat 0)
# 40 quarter-note beats across 26.678s => 89.96 BPM (179.9 BPM double-time, matching Boung Soung!)
T_LAUNCH = 1.588
T_LAND = 28.266
BEAT = (T_LAND - T_LAUNCH) / 40.0  # 0.66695 s per beat


def beat_t(b: float) -> float:
    return T_LAUNCH + b * BEAT


def m2f(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def timeline(sec: float) -> np.ndarray:
    return np.arange(max(1, round(sec * SR)), dtype=np.float64) / SR


def white(n: int) -> np.ndarray:
    return RNG.normal(0.0, 1.0, n)


def bandpass(x: np.ndarray, lo: float, hi: float, order: int = 2) -> np.ndarray:
    lo = max(15.0, min(lo, SR * 0.45))
    hi = max(lo + 20.0, min(hi, SR * 0.48))
    sos = butter(order, [lo, hi], btype="bandpass", fs=SR, output="sos")
    return sosfilt(sos, x, axis=-1)


def lowpass(x: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    cutoff = max(30.0, min(cutoff, SR * 0.47))
    sos = butter(order, cutoff, btype="lowpass", fs=SR, output="sos")
    return sosfilt(sos, x, axis=-1)


def highpass(x: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    cutoff = max(15.0, min(cutoff, SR * 0.45))
    sos = butter(order, cutoff, btype="highpass", fs=SR, output="sos")
    return sosfilt(sos, x, axis=-1)


def formant_body(x: np.ndarray, resonances: list[tuple[float, float, float]], dry: float = 0.35) -> np.ndarray:
    y = x * dry
    for freq, q, gain in resonances:
        if 40.0 < freq < SR * 0.45:
            b, a = iirpeak(freq, q, fs=SR)
            y = y + sosfilt(tf2sos(b, a), x) * gain
    return y


def pan_stereo(x: np.ndarray, pan: float) -> np.ndarray:
    p = float(np.clip(pan, -0.95, 0.95))
    angle = (p + 1.0) * (np.pi * 0.25)
    return np.vstack([x * math.cos(angle), x * math.sin(angle)])


def attack(t: np.ndarray, tau_s: float) -> np.ndarray:
    return 1.0 - np.exp(-t / max(1e-5, tau_s))


def smooth_fade(t: np.ndarray, dur: float, fade_in: float = 0.006, fade_out: float = 0.05) -> np.ndarray:
    fi = np.clip(t / max(1e-5, fade_in), 0.0, 1.0)
    fo = np.clip((dur - t) / max(1e-5, fade_out), 0.0, 1.0)
    return (fi * fi * (3.0 - 2.0 * fi)) * (fo * fo * (3.0 - 2.0 * fo))


def gauss(t: np.ndarray, mid: float, w: float) -> np.ndarray:
    return np.exp(-(((t - mid) / w) ** 2))


def noise_band(n: int, lo: float, hi: float, order: int = 2) -> np.ndarray:
    y = bandpass(white(n), lo, hi, order)
    return y / (np.std(y) + 1e-10)


def karplus_strong(freq: float, dur: float, decay: float = 0.996,
                   brightness: float = 0.58, pick_pos: float = 0.18,
                   exc_cutoff: float = 6500.0) -> np.ndarray:
    """
    Fast block-vectorized Karplus-Strong plucked/struck physical string waveguide
    with fractional delay interpolation and pick-position comb filtering.
    """
    n_out = max(128, round(dur * SR))
    period = SR / max(30.0, freq)
    L = int(math.floor(period))
    frac = period - L
    if L < 4:
        L = 4
        frac = 0.0

    # Initial excitation noise burst shaped by hammer/pick stiffness & pluck point
    exc = lowpass(white(L + 8), exc_cutoff, order=2)[:L]
    # Pick-position comb notch (authentic plucked string harmonic signature!)
    p_shift = max(1, min(L - 1, round(L * pick_pos)))
    exc_comb = exc.copy()
    exc_comb[p_shift:] -= 0.72 * exc[:-p_shift]
    exc_comb -= np.mean(exc_comb)
    exc_comb /= (np.max(np.abs(exc_comb)) + 1e-8)

    out = np.zeros(n_out + L + 4, dtype=np.float64)
    out[:L] = exc_comb

    # Vectorized block recursion advancing L samples per step!
    # Loop filter: weighted 2-point lowpass + fractional delay interpolation
    w0 = brightness
    w1 = 1.0 - brightness
    pos = L
    # Keep track of the previous sample right before the block for seamless filtering
    while pos < n_out:
        end = min(pos + L, n_out)
        seg_len = end - pos
        # Source samples delayed by L and L+1 for fractional tuning accuracy
        s0 = out[pos - L:pos - L + seg_len]
        s1 = out[pos - L - 1:pos - L - 1 + seg_len] if pos - L - 1 >= 0 else np.concatenate([[0.0], s0[:-1]])
        s2 = out[pos - L - 2:pos - L - 2 + seg_len] if pos - L - 2 >= 0 else np.concatenate([[0.0], s1[:-1]])
        # Linear fractional delay interpolation
        interp_cur = (1.0 - frac) * s0 + frac * s1
        interp_prev = (1.0 - frac) * s1 + frac * s2
        out[pos:end] = decay * (w0 * interp_cur + w1 * interp_prev)
        pos = end

    y = out[:n_out]
    return y


# Stereo mixing buses
bus_chapei = np.zeros((2, N))
bus_khim = np.zeros((2, N))
bus_roneat = np.zeros((2, N))
bus_khloy = np.zeros((2, N))
bus_tro = np.zeros((2, N))
bus_gongs = np.zeros((2, N))
bus_perc = np.zeros((2, N))
bus_bass = np.zeros((2, N))
bus_pads = np.zeros((2, N))
bus_air = np.zeros((2, N))
bus_reverb_send = np.zeros((2, N))
bus_delay_send = np.zeros((2, N))


def place(bus: np.ndarray, t0: float, sig: np.ndarray, gain: float = 1.0,
          pan: float = 0.0, rev: float = 0.0, dly: float = 0.0) -> None:
    i0 = round(t0 * SR)
    st = sig if sig.ndim == 2 else pan_stereo(sig, pan)
    s0 = max(0, -i0)
    s1 = min(st.shape[1], N - i0)
    if s1 <= s0:
        return
    chunk = st[:, s0:s1] * gain
    bus[:, i0 + s0:i0 + s1] += chunk
    if rev > 0.0:
        bus_reverb_send[:, i0 + s0:i0 + s1] += chunk * rev
    if dly > 0.0:
        bus_delay_send[:, i0 + s0:i0 + s1] += chunk * dly


# =============================================================================
# 1. AUTHENTIC KHMER TRADITIONAL INSTRUMENTS (WAVEGUIDE, MODAL & FORMANT DSP)
# =============================================================================

def synth_chapei(midi: float, dur: float = 1.15, vel: float = 1.0,
                 slide_semi: float = 0.0, slide_ms: float = 70.0,
                 drone: bool = False) -> np.ndarray:
    """
    Chapei Dang Veng (ចាប៉ីដងវែង): 2-string long-necked Cambodian plucked lute.
    Real Karplus-Strong waveguide string (with time-warped smooth pitch slide when
    requested!), horn-pick transient, subtle Khmer bridge buzz, & woody soundbox.
    """
    f_tgt = m2f(midi + RNG.normal(0.0, 0.025))
    ks_decay = 0.9968 if drone else 0.9952
    ks_bright = 0.56 if drone else 0.66
    # Render pure physical Karplus-Strong waveguide string
    raw = karplus_strong(f_tgt, dur + 0.08, decay=ks_decay, brightness=ks_bright,
                         pick_pos=0.25 if drone else 0.16, exc_cutoff=5800.0 if not drone else 3400.0)

    # If expressive Khmer slide requested, smoothly resample the time-axis of the physical string!
    if abs(slide_semi) > 0.01:
        t = timeline(dur)
        ratio_start = 2.0 ** (slide_semi / 12.0)
        tau_sl = max(0.014, slide_ms * 0.001)
        speed = 1.0 + (ratio_start - 1.0) * np.exp(-t / tau_sl)
        idx = np.cumsum(speed)
        idx = np.clip(idx, 0.0, len(raw) - 2.0)
        y = np.interp(idx, np.arange(len(raw)), raw)
    else:
        y = raw[:round(dur * SR)]
        t = np.arange(len(y)) / SR

    # Horn-pick pluck bite + subtle Chapei flat-bridge nonlinear harmonic edge
    pick = noise_band(len(y), 1500, 5800) * np.exp(-t / 0.0042) * (0.24 if not drone else 0.14)
    y = y + pick
    y = np.tanh(y * (1.55 + 0.45 * vel)) - 0.07 * np.tanh((y * y) * 2.4)

    # Resonant Chapei hollow-wood soundboard formants (warm woody punch + nasal clarity)
    y = formant_body(y, [(195.0, 3.0, 0.46), (510.0, 3.6, 0.36), (1380.0, 4.0, 0.30), (2650.0, 4.5, 0.14)], dry=0.42)
    y = highpass(y, 90.0)
    y *= attack(t, 0.0018) * smooth_fade(t, len(y) / SR, 0.0015, 0.065)
    return y / (np.max(np.abs(y)) + 1e-8) * 0.80 * vel


def synth_khim(midi: float, dur: float = 1.45, vel: float = 1.0) -> np.ndarray:
    """
    Khim (ឃឹម): Khmer hammered dulcimer (Vanthan's signature instrument!).
    Two slightly detuned physical Karplus-Strong steel strings per course struck
    by a crisp flexible bamboo hammer over a luminous wooden resonator box.
    """
    f0 = m2f(midi + RNG.normal(0.0, 0.018))
    n_samp = round(dur * SR)
    t = np.arange(n_samp) / SR

    # Double unison steel strings (detuned +/- 3.5 cents for unmistakable dulcimer shimmer!)
    s1 = karplus_strong(f0 * (2.0 ** (-0.035 / 12.0)), dur, decay=0.9964, brightness=0.72, pick_pos=0.14, exc_cutoff=11500.0)
    s2 = karplus_strong(f0 * (2.0 ** (+0.038 / 12.0)), dur, decay=0.9962, brightness=0.70, pick_pos=0.15, exc_cutoff=11000.0)
    y = (s1[:n_samp] + s2[:n_samp]) * 0.52

    # Crisp bamboo-hammer strike ping (gives the instant hammered-dulcimer sparkle)
    hammer = noise_band(n_samp, 2600, 10500) * np.exp(-t / 0.0032) * 0.30
    hammer_ping = np.sin(TAU * min(f0 * 2.004, 10000.0) * t) * np.exp(-t / 0.045) * 0.22
    y = y + hammer + hammer_ping

    # Trapezoidal wooden box resonance + airy crystal sheen
    y = formant_body(y, [(410.0, 2.8, 0.25), (1250.0, 3.6, 0.22), (3250.0, 4.2, 0.26)], dry=0.58)
    y = highpass(y, 190.0)
    y *= attack(t, 0.0010) * smooth_fade(t, dur, 0.0008, 0.075)
    return y / (np.max(np.abs(y)) + 1e-8) * 0.74 * vel


def add_khim_tremolo(t_start: float, t_end: float, midi: float, vel_start: float,
                     vel_end: float, pan: float = 0.28, rate_hz: float = 14.0,
                     rev: float = 0.42, dly: float = 0.22) -> None:
    """Authentic Vanthan alternating-mallet Khim tremolo swell."""
    step = 1.0 / rate_hz
    t = t_start
    idx = 0
    span = max(0.05, t_end - t_start)
    while t < t_end:
        u = (t - t_start) / span
        v = vel_start + (vel_end - vel_start) * u
        v *= 1.0 if idx % 2 == 0 else 0.85
        jitter = RNG.uniform(-0.0025, 0.0025)
        note_pan = pan + (-0.07 if idx % 2 == 0 else 0.07)
        place(bus_khim, t + jitter, synth_khim(midi, 0.68, v), 0.44, note_pan, rev=rev, dly=dly)
        t += step
        idx += 1


def synth_roneat(midi: float, vel: float = 1.0, hard: float = 0.48) -> np.ndarray:
    """
    Roneat Ek (រនាតឯក): Lead Pinpeat bamboo xylophone.
    Seasoned curved bamboo bars resonating over a wooden boat-shaped trough.
    """
    dur = 0.72
    t = timeline(dur)
    f0 = m2f(midi + RNG.normal(0.0, 0.025))
    d_scale = float(np.clip((520.0 / f0) ** 0.42, 0.42, 1.45))

    partials = [
        (1.000, 1.00, 0.160),
        (2.970, 0.38 + 0.18 * hard, 0.045),
        (5.310, 0.15 + 0.11 * hard, 0.017),
        (7.920, 0.05 + 0.05 * hard, 0.008),
    ]
    y = np.zeros_like(t)
    for ratio, amp, dec in partials:
        if f0 * ratio < 15500.0:
            y += amp * np.sin(TAU * f0 * ratio * t + RNG.uniform(0, 0.6)) * np.exp(-t / (dec * d_scale))

    # Boat-shaped trough cavity resonance + crisp wood/cloth mallet click
    y += 0.28 * np.sin(TAU * (f0 * 0.501) * t) * np.exp(-t / 0.048)
    y += (0.16 + 0.15 * hard) * noise_band(len(t), 1500, 6200) * np.exp(-t / 0.0036)
    y = highpass(y, 130.0)
    y *= attack(t, 0.0012) * smooth_fade(t, dur, 0.001, 0.045)
    return y / (np.max(np.abs(y)) + 1e-8) * 0.76 * vel


def add_roneat_octave(t0: float, midi: float, vel: float = 1.0, pan: float = -0.18,
                      hard: float = 0.48, rev: float = 0.34, dly: float = 0.14) -> None:
    """Traditional Pinpeat octave-doubled Roneat Ek mallet technique."""
    place(bus_roneat, t0, synth_roneat(midi, vel, hard), 0.44, pan + 0.09, rev=rev, dly=dly)
    place(bus_roneat, t0 + 0.007 + RNG.uniform(-0.002, 0.002),
          synth_roneat(midi - 12, vel * 0.74, hard * 0.8), 0.28, pan - 0.11, rev=rev * 0.8)


def synth_khloy_phrase(notes: list[tuple[float, float, float, float, float]],
                       pan: float = 0.08, gain: float = 0.46,
                       rev: float = 0.56, dly: float = 0.28) -> None:
    """
    Khloy (ខ្លុយ): Khmer bamboo duct flute.
    Warm, breathy wooden tone with dynamic breath-pressure harmonic bloom (soft attacks
    are pure hollow wood; swells bloom warmly), realistic edge-chiff air turbulence,
    authentic Khmer pitch scoops & kbach grace flicks, and gentle delayed vibrato.
    """
    if not notes:
        return
    t_min = min(n[0] for n in notes)
    t_max = max(n[0] + n[1] for n in notes) + 0.35
    total_dur = t_max - t_min
    t = timeline(total_dur)
    n_samp = len(t)

    freq_curve = np.full(n_samp, m2f(notes[0][2]), dtype=np.float64)
    amp_env = np.zeros(n_samp, dtype=np.float64)
    chiff_env = np.zeros(n_samp, dtype=np.float64)
    vib_depth = np.zeros(n_samp, dtype=np.float64)

    for idx, (ts, d, midi, vel, scoop) in enumerate(notes):
        t_rel = ts - t_min
        i0 = max(0, round(t_rel * SR))
        i1 = min(n_samp, round((t_rel + d) * SR))
        if i1 <= i0:
            continue
        seg_t = np.arange(i1 - i0) / SR
        f_tgt = m2f(midi)

        if idx > 0 and (ts - (notes[idx - 1][0] + notes[idx - 1][1])) < 0.07:
            f_prev = m2f(notes[idx - 1][2])
            f_seg = f_tgt + (f_prev - f_tgt) * np.exp(-seg_t / 0.032)
        elif abs(scoop) > 0.01:
            f_from = m2f(midi + scoop)
            f_seg = f_tgt + (f_from - f_tgt) * np.exp(-seg_t / 0.062)
        else:
            f_seg = np.full_like(seg_t, f_tgt)

        # Delicate traditional Khmer kbach ornament turn on sustained melodic peaks
        if d > 0.72 and vel > 0.75:
            orn_t = d * 0.44
            f_seg = f_seg * (2.0 ** ((1.85 / 12.0) * gauss(seg_t, orn_t, 0.020)))

        freq_curve[i0:i1] = f_seg
        # Soft breath onset & lyrical human phrasing swell
        atk = 1.0 - np.exp(-seg_t / 0.072)
        rel = np.clip((d - seg_t) / 0.11, 0.0, 1.0) ** 1.35
        arch = 0.72 + 0.28 * np.sin(np.pi * np.clip(seg_t / max(0.06, d), 0.0, 1.0))
        env_seg = atk * rel * arch * vel
        amp_env[i0:i1] = np.maximum(amp_env[i0:i1], env_seg)
        # Authentic bamboo duct breath chiff at onset + silky air stream
        chiff = 0.80 * np.exp(-seg_t / 0.048) + 0.22
        chiff_env[i0:i1] = np.maximum(chiff_env[i0:i1], chiff * env_seg)
        vib_depth[i0:i1] = np.clip((seg_t - 0.18) / 0.26, 0.0, 1.0) * 0.0075

    freq_smooth = lowpass(freq_curve, 36.0, order=2)
    vib = 1.0 + vib_depth * np.sin(TAU * 5.05 * t + 0.35 * np.sin(TAU * 0.55 * t))
    phase = TAU * np.cumsum(freq_smooth * vib) / SR

    # Dynamic breath-driven harmonics (hollow wooden fundamental, harmonics bloom only on strong breath!)
    p_dyn = np.clip(amp_env, 0.0, 1.0)
    tone = (
        1.00 * p_dyn * np.sin(phase)
        + 0.20 * (p_dyn ** 1.65) * np.sin(2.0 * phase + 0.25)
        + 0.065 * (p_dyn ** 2.10) * np.sin(3.0 * phase + 0.65)
        + 0.015 * (p_dyn ** 2.40) * np.sin(4.0 * phase + 1.0)
    )
    # Silky bamboo air-jet turbulence
    breath = noise_band(n_samp, 1250, 4200) * 0.15 + noise_band(n_samp, 520, 1300) * 0.075
    y = tone + breath * chiff_env
    y = formant_body(y, [(620.0, 2.0, 0.20), (1450.0, 2.8, 0.12)], dry=0.76)
    y = lowpass(highpass(y, 260.0), 4600.0)
    place(bus_khloy, t_min, y, gain=gain, pan=pan, rev=rev, dly=dly)


def synth_tro_phrase(notes: list[tuple[float, float, float, float, float]],
                     pan: float = -0.10, gain: float = 0.44,
                     rev: float = 0.54, dly: float = 0.22) -> None:
    """
    Tro Sau / Tro Ou (ទ្រសោ / ទ្រអ៊ូ): 2-string Khmer bowed fiddle.
    Warm, vocal, silk-stringed acoustic character with slow expressive bow swells,
    dynamic bow-pressure harmonic brightness (never static buzz!), nasal coconut/wood
    resonator formants, and emotional Khmer slides.
    """
    if not notes:
        return
    t_min = min(n[0] for n in notes)
    t_max = max(n[0] + n[1] for n in notes) + 0.42
    total_dur = t_max - t_min
    t = timeline(total_dur)
    n_samp = len(t)

    freq_curve = np.full(n_samp, m2f(notes[0][2]), dtype=np.float64)
    bow_env = np.zeros(n_samp, dtype=np.float64)
    vib_depth = np.zeros(n_samp, dtype=np.float64)

    for idx, (ts, d, midi, vel, slide_semi) in enumerate(notes):
        t_rel = ts - t_min
        i0 = max(0, round(t_rel * SR))
        i1 = min(n_samp, round((t_rel + d) * SR))
        if i1 <= i0:
            continue
        seg_t = np.arange(i1 - i0) / SR
        f_tgt = m2f(midi)

        if idx > 0 and (ts - (notes[idx - 1][0] + notes[idx - 1][1])) < 0.08:
            f_prev = m2f(notes[idx - 1][2])
            f_seg = f_tgt + (f_prev - f_tgt) * np.exp(-seg_t / 0.058)
        elif abs(slide_semi) > 0.01:
            f_from = m2f(midi + slide_semi)
            f_seg = f_tgt + (f_from - f_tgt) * np.exp(-seg_t / 0.085)
        else:
            f_seg = np.full_like(seg_t, f_tgt)

        freq_curve[i0:i1] = f_seg
        # Slower organic bow-hair catch -> lyrical human swell -> gentle lift off string
        atk = 1.0 - np.exp(-seg_t / 0.098)
        rel = np.clip((d - seg_t) / 0.13, 0.0, 1.0) ** 1.4
        swell = 0.68 + 0.32 * np.sin(np.pi * np.clip(seg_t / max(0.08, d), 0.0, 1.0))
        bow_env[i0:i1] = np.maximum(bow_env[i0:i1], atk * rel * swell * vel)
        vib_depth[i0:i1] = np.clip((seg_t - 0.14) / 0.26, 0.0, 1.0) * 0.012

    freq_smooth = lowpass(freq_curve, 26.0, order=2)
    vib = 1.0 + vib_depth * np.sin(TAU * 5.55 * t + 0.35 * np.sin(TAU * 0.7 * t))
    phase = TAU * np.cumsum(freq_smooth * vib) / SR

    # Dynamic bow-pressure harmonic brightness (soft bow = warm woody fundamental;
    # expressive push = singing nasal overtones!)
    p = np.clip(bow_env, 0.0, 1.0)
    bow_tone = np.zeros(n_samp, dtype=np.float64)
    harm_specs = [
        (1, 1.00, 1.00), (2, 0.62, 1.25), (3, 0.42, 1.45),
        (4, 0.25, 1.65), (5, 0.15, 1.85), (6, 0.085, 2.05),
        (7, 0.045, 2.25), (8, 0.022, 2.40),
    ]
    for k, w, exp_p in harm_specs:
        bow_tone += w * (p ** exp_p) * np.sin(k * phase + 0.15 * k)

    # Subtle silk-on-horsehair rosin sheen
    rosin = noise_band(n_samp, 1500, 4400) * 0.065 * p
    y = bow_tone * 0.56 + rosin
    # Authentic Tro Sau vocal/nasal coconut-shell + hardwood cylinder formants
    y = formant_body(
        y,
        [(420.0, 3.0, 0.46), (820.0, 3.8, 0.42), (1680.0, 4.4, 0.32), (2950.0, 5.0, 0.12)],
        dry=0.20,
    )
    y = lowpass(highpass(y, 200.0), 4100.0)
    place(bus_tro, t_min, y, gain=gain, pan=pan, rev=rev, dly=dly)


def synth_kong_vong(midi: float, dur: float = 3.2, vel: float = 1.0) -> np.ndarray:
    """Kong Vong Thom (គងវង់ធំ): Ceremonial bossed bronze gong with beating shimmer."""
    t = timeline(dur)
    f0 = m2f(midi)
    f_sweep = f0 * (1.0 + 0.0055 * np.exp(-t / 0.075))
    ph = TAU * np.cumsum(f_sweep) / SR
    modes = [
        (1.000, 1.00, 1.40),
        (1.0036, 0.44, 1.30),  # Slow bronze breathing shimmer
        (1.498, 0.16, 0.68),
        (2.008, 0.34, 0.70),
        (2.975, 0.13, 0.36),
        (4.140, 0.065, 0.19),
    ]
    y = np.zeros_like(t)
    for ratio, amp, dec in modes:
        if f0 * ratio < 12000.0:
            y += amp * np.sin(ratio * ph + RNG.uniform(0, TAU)) * np.exp(-t / (dec * (dur / 3.0)))
    mallet = noise_band(len(t), 130, 580) * np.exp(-t / 0.020) * 0.24
    y = lowpass(highpass(y * 0.56 + mallet, 62.0), 6200.0)
    y *= attack(t, 0.0075) * smooth_fade(t, dur, 0.005, 0.24)
    return y / (np.max(np.abs(y)) + 1e-8) * 0.76 * vel


def synth_chhing(open_stroke: bool = True, vel: float = 1.0) -> np.ndarray:
    """Chhing (ឈឹង): Glassy bronze Khmer finger cymbals (open 'chhing' / closed 'chheup')."""
    dur = 0.64 if open_stroke else 0.075
    t = timeline(dur)
    freqs = [3240, 3288, 4780, 6250, 7960, 9820, 11850]
    amps = [0.72, 0.58, 0.82, 0.52, 0.40, 0.26, 0.16]
    base_dec = 0.24 if open_stroke else 0.015
    y = np.zeros_like(t)
    for f, a in zip(freqs, amps):
        fr = f * RNG.uniform(0.997, 1.003)
        dec = base_dec * (4600.0 / fr) ** 0.42
        y += a * np.sin(TAU * fr * t + RNG.uniform(0, TAU)) * np.exp(-t / dec)
    strike = noise_band(len(t), 4800, 14000) * np.exp(-t / (0.006 if open_stroke else 0.0032)) * 0.24
    y = highpass(y * 0.56 + strike, 2400.0)
    y *= attack(t, 0.0004) * smooth_fade(t, dur, 0.0003, 0.012)
    return y / (np.max(np.abs(y)) + 1e-8) * 0.44 * vel


def synth_skor_thom(f_base: float = 58.0, vel: float = 1.0) -> np.ndarray:
    """Skor Thom (ស្គរធំ): Deep authoritative ceremonial Khmer barrel drum + modern punch."""
    dur = 1.05
    t = timeline(dur)
    f_env = f_base * (1.0 + 0.65 * np.exp(-t / 0.019) + 0.16 * np.exp(-t / 0.085))
    ph = TAU * np.cumsum(f_env) / SR
    y = (
        1.00 * np.sin(ph) * np.exp(-t / 0.23)
        + 0.34 * np.sin(1.58 * ph + 0.4) * np.exp(-t / 0.095)
        + 0.16 * np.sin(2.14 * ph + 0.9) * np.exp(-t / 0.055)
    )
    stick = noise_band(len(t), 160, 1400) * np.exp(-t / 0.014) * 0.34
    crack = noise_band(len(t), 1900, 5800) * np.exp(-t / 0.0038) * 0.18
    y = np.tanh((y + stick + crack) * 1.25)
    y *= attack(t, 0.0009) * smooth_fade(t, dur, 0.0008, 0.08)
    return y / (np.max(np.abs(y)) + 1e-8) * 0.90 * vel


def synth_samphor(kind: str = "teung", vel: float = 1.0) -> np.ndarray:
    """Samphor (សំភោរ): Expressive horizontal double-headed Khmer hand drum."""
    if kind == "teung":
        dur, f0, dec, slap = 0.50, 114.0, 0.13, 0.18
    elif kind == "ting":
        dur, f0, dec, slap = 0.40, 196.0, 0.105, 0.26
    else:  # 'tup' crisp damped palm slap
        dur, f0, dec, slap = 0.16, 315.0, 0.032, 0.60

    t = timeline(dur)
    f0 *= RNG.uniform(0.988, 1.012)
    f_env = f0 * (1.0 + 0.30 * np.exp(-t / 0.011))
    ph = TAU * np.cumsum(f_env) / SR
    y = (
        1.00 * np.sin(ph) * np.exp(-t / dec)
        + 0.42 * np.sin(1.56 * ph + 0.3) * np.exp(-t / (dec * 0.55))
        + 0.22 * np.sin(2.12 * ph + 0.8) * np.exp(-t / (dec * 0.34))
    )
    skin = noise_band(len(t), 580, 4200) * np.exp(-t / 0.012) * slap
    body = noise_band(len(t), 115, 460) * np.exp(-t / 0.032) * 0.20
    y = y + skin + body
    y *= attack(t, 0.0010) * smooth_fade(t, dur, 0.0008, 0.022)
    return y / (np.max(np.abs(y)) + 1e-8) * 0.68 * vel


# =============================================================================
# 2. VANTHAN MODERN LIVE-BAND LAYER (NYLON/ACOUSTIC CHORD PLUCK, 808, AIR)
# =============================================================================

def synth_acoustic_chord(midis: list[int], dur: float = 1.6, vel: float = 1.0,
                         strum_ms: float = 24.0) -> np.ndarray:
    """
    Warm strummed acoustic/nylon guitar chord (just like Vanthan's live AMS 2021 set!),
    replacing thick synth pads with organic live-band harmonic warmth.
    """
    n_tot = round((dur + 0.25) * SR)
    out = np.zeros((2, n_tot), dtype=np.float64)
    for j, m in enumerate(midis):
        off = round(j * strum_ms * 0.001 * SR)
        f = m2f(m + RNG.normal(0.0, 0.02))
        s = karplus_strong(f, dur, decay=0.9960, brightness=0.40, pick_pos=0.26, exc_cutoff=2350.0)
        s = formant_body(s, [(115.0, 2.6, 0.34), (245.0, 3.0, 0.28), (560.0, 3.4, 0.14)], dry=0.48)
        t = np.arange(len(s)) / SR
        s *= attack(t, 0.006) * smooth_fade(t, len(s) / SR, 0.004, 0.14)
        s /= (np.max(np.abs(s)) + 1e-8)
        pan = -0.34 + j * 0.19
        st = pan_stereo(s * (0.22 * vel), pan)
        e = min(n_tot, off + st.shape[1])
        if e > off:
            out[:, off:e] += st[:, :e - off]
    return out


def synth_sub_808(midi: float, dur: float, vel: float = 1.0,
                  glide_from: float | None = None) -> np.ndarray:
    """Velvety modern Vanthan/Baramey sub-bass with clean 2nd-harmonic translation."""
    t = timeline(dur)
    f_tgt = m2f(midi)
    if glide_from is not None:
        f_start = m2f(glide_from)
        f_env = f_tgt + (f_start - f_tgt) * np.exp(-t / 0.072)
    else:
        f_env = f_tgt * (1.0 + 0.07 * np.exp(-t / 0.016))
    ph = TAU * np.cumsum(f_env) / SR
    y = 1.00 * np.sin(ph) + 0.28 * np.sin(2.0 * ph + 0.1) + 0.075 * np.sin(3.0 * ph + 0.3)
    y = lowpass(y, 250.0, order=2)
    env = attack(t, 0.012) * np.exp(-t / max(0.82, dur * 0.92)) * np.clip((dur - t) / 0.065, 0.0, 1.0)
    return y * env * 0.62 * vel


def synth_mist_pad(chord_midis: list[int], dur: float, vel: float = 1.0) -> np.ndarray:
    """Ultra-subtle airy highland mist pad (scooped midrange so Khmer acoustics shine)."""
    t = timeline(dur + 0.9)
    out = np.zeros((2, len(t)), dtype=np.float64)
    for j, m in enumerate(chord_midis):
        part = np.zeros_like(t)
        for det in (-0.06, 0.0, 0.062):
            f = m2f(m + det)
            ph = TAU * f * t + 0.18 * np.sin(TAU * (0.55 + 0.09 * j) * t) + RNG.uniform(0, TAU)
            part += np.sin(ph) + 0.25 * np.sin(2.0 * ph)
        part = lowpass(part, 1050.0, order=2)
        env = attack(t, 0.45) * np.clip((dur + 0.9 - t) / 0.9, 0.0, 1.0) ** 1.4
        pan = (-0.60 if j % 2 == 0 else 0.60)
        out += pan_stereo(part * env * (1.0 - 0.08 * j), pan)
    out /= max(1.0, np.max(np.abs(out)))
    return out * 0.15 * vel


def synth_rim_snap(vel: float = 1.0) -> np.ndarray:
    """Crisp organic wooden rim + layered hand-clap for Vanthan live-fusion groove."""
    dur = 0.22
    t = timeline(dur)
    body = np.sin(TAU * 425.0 * t * np.exp(-t * 5.0)) * np.exp(-t / 0.015) * 0.46
    snap = noise_band(len(t), 1400, 7400) * np.exp(-t / 0.020) * 0.78
    flam = noise_band(len(t), 2000, 8800) * gauss(t, 0.010, 0.0034) * 0.42
    y = (body + snap + flam) * attack(t, 0.0007)
    return y / (np.max(np.abs(y)) + 1e-8) * 0.48 * vel


def synth_shaker(vel: float = 1.0) -> np.ndarray:
    """Subtle organic bamboo/seed shaker adding live rhythmic breath."""
    dur = 0.085
    t = timeline(dur)
    env = gauss(t, 0.022, 0.014) * np.exp(-t / 0.032)
    y = noise_band(len(t), 4600, 12500) * env
    return y / (np.max(np.abs(y)) + 1e-8) * 0.18 * vel


def add_cinematic_impact(t0: float, strength: float = 1.0) -> None:
    """Deep sub-cinematic mountain wind + earth pulse synced to Launch & Touchdown."""
    t = timeline(1.6)
    f_env = 44.0 + 46.0 * np.exp(-t / 0.028)
    ph = TAU * np.cumsum(f_env) / SR
    sub_boom = np.sin(ph) * np.exp(-t / 0.28) * 0.72
    air_thump = noise_band(len(t), 55, 240) * np.exp(-t / 0.22) * 0.48
    y = (sub_boom + air_thump) * attack(t, 0.003)
    place(bus_air, t0, y, gain=0.45 * strength, pan=0.0, rev=0.42)


def add_mountain_air() -> None:
    """Gentle Khnorng Phsar ridge wind & sculpted stereo passes synced to dives."""
    T = timeline(DUR)
    breeze_env = np.interp(
        T,
        [0.0, 1.5, 2.2, 5.8, 7.2, 9.6, 12.2, 14.8, 17.6, 20.4, 24.5, 28.2, 28.5, 30.0],
        [0.24, 0.14, 0.48, 0.85, 0.95, 0.78, 0.28, 0.34, 0.88, 0.74, 0.56, 0.70, 0.18, 0.20],
    )
    for ch in (0, 1):
        drift = np.interp(T, np.linspace(0, DUR, 120), RNG.uniform(0.82, 1.18, 120))
        w = (
            noise_band(N, 85, 310) * 0.022
            + noise_band(N, 310, 1180) * 0.015
            + noise_band(N, 1250, 4000) * 0.0055 * breeze_env
        )
        bus_air[ch] += w * breeze_env * drift

    # Crisp stereo flight-pass wind swooshes synced to key choreography beats
    swooshes = [
        (1.59, 0.62, 0.22, -0.15, 340),  # Launch off summit rock
        (6.92, 0.68, 0.20, 0.52, 420),   # Low Pass #1 banking left
        (10.10, 0.58, 0.15, -0.40, 480), # Heroic pull-up climb
        (15.59, 0.62, 0.18, -0.45, 560), # Mid-air barrel roll spin!
        (17.60, 0.64, 0.20, 0.48, 430),  # Low Pass #2 drop
        (25.60, 0.58, 0.16, -0.35, 500), # Final crest tuck flip
        (28.27, 0.75, 0.22, 0.0, 290),   # Touchdown settle
    ]
    for tc, span, amp, pan, f in swooshes:
        t = timeline(span)
        u = t / span
        shape = np.sin(np.pi * u) ** 2.1
        y = (noise_band(len(t), f * 0.45, f * 1.65) * 0.68 + noise_band(len(t), f * 2.0, f * 5.4) * 0.26) * shape
        place(bus_air, tc - span * 0.52, y, gain=amp, pan=pan, rev=0.25)

    add_cinematic_impact(T_LAUNCH, 0.85)
    add_cinematic_impact(T_LAND, 1.05)


# =============================================================================
# 3. COMPOSITION: "BOUNG SOUNG ABOVE KHNORNG PHSAR" (v2)
#    Dynamic, breathing Vanthan arrangement — every Khmer instrument gets room to shine!
# =============================================================================

def compose() -> None:
    add_mountain_air()

    # -------------------------------------------------------------------------
    # A. INTRO (0.000s - 1.588s): Sacred "Boung Soung" Spirit Invocation
    # -------------------------------------------------------------------------
    place(bus_gongs, 0.010, synth_kong_vong(50, 3.8, 1.00), 0.64, -0.08, rev=0.60)
    place(bus_gongs, 0.028, synth_kong_vong(62, 3.2, 0.58), 0.34, 0.18, rev=0.62)
    place(bus_pads, 0.00, synth_mist_pad([50, 57, 64, 65], 1.55, 0.90), 0.72, rev=0.45)

    # Shimmering Khim crystalline invocation arpeggio (Vanthan's signature entrance!)
    for k, (dt, m, v) in enumerate([
        (0.12, 69, 0.78), (0.22, 72, 0.84), (0.32, 74, 0.92),
        (0.43, 77, 0.96), (0.55, 81, 1.00), (0.72, 74, 0.74),
    ]):
        place(bus_khim, dt, synth_khim(m, 1.55, v), 0.52, -0.26 + k * 0.11, rev=0.48, dly=0.26)

    # Opening Chapei resonant tonic drone + expressive finger-slide call
    place(bus_chapei, 0.06, synth_chapei(50, 1.85, 0.86, drone=True), 0.62, -0.24, rev=0.38)
    place(bus_chapei, 0.92, synth_chapei(57, 0.95, 0.88, slide_semi=-2.0, slide_ms=75), 0.60, -0.26, rev=0.34)

    # Haunting Khloy solo call across the misty peaks
    synth_khloy_phrase([
        (0.26, 0.42, 69, 0.76, -1.8),  # A4 scoop up
        (0.68, 0.36, 74, 0.90, 0.0),   # D5
        (1.04, 0.24, 72, 0.80, 0.0),   # C5
        (1.28, 0.26, 74, 0.84, 0.0),   # D5 -> leap!
    ], pan=0.06, gain=0.52, rev=0.60, dly=0.32)

    # Ceremonial Chhing count + Samphor crouch roll leading into launch
    place(bus_perc, 0.66, synth_chhing(True, 0.86), 0.60, 0.26, rev=0.40)
    place(bus_perc, 1.24, synth_chhing(False, 0.94), 0.62, 0.26, rev=0.24)
    for dt, kind, v in [
        (1.25, "ting", 0.58), (1.36, "teung", 0.74),
        (1.45, "ting", 0.82), (1.52, "tup", 0.92),
    ]:
        place(bus_perc, dt, synth_samphor(kind, v), 0.62, -0.14, rev=0.26)

    # -------------------------------------------------------------------------
    # B. HARMONY, ACOUSTIC LIVE CHORDS, SUB-BASS & CEREMONIAL GONGS (BARS 0..9)
    # -------------------------------------------------------------------------
    bar_harmony = [
        (0, 50, 38, [50, 57, 64, 65], None, None),
        (1, 46, 34, [46, 53, 57, 62], None, None),
        (2, 48, 36, [48, 55, 62, 64], None, None),
        (3, 45, 33, [45, 52, 57, 60], 50, [50, 57, 62, 65]),
        (4, 53, 41, [53, 57, 60, 64], 55, [55, 62, 65, 69]),
        (5, 45, 33, [45, 52, 60, 64], 48, [48, 55, 62, 65]),
        (6, 50, 38, [50, 57, 64, 65], None, None),
        (7, 46, 34, [46, 53, 57, 62], None, None),
        (8, 43, 31, [43, 50, 57, 58], 48, [48, 55, 62, 65]),
        (9, 46, 34, [46, 53, 57, 62], 45, [45, 52, 57, 62]),
    ]

    prev_sub = 38
    for bar, root, sub_m, chord, root2, chord2 in bar_harmony:
        t0 = beat_t(bar * 4)
        dream = (bar == 4)
        buildup = (bar == 5)
        climax = (bar >= 6)

        # Subtle airy highland mist pad (cleanly out of the way of acoustic instruments)
        if chord2 is None:
            place(bus_pads, t0 - 0.16, synth_mist_pad(chord, BEAT * 4.0, 0.85 if climax else 0.72), 0.65, rev=0.42)
            # Live-band warm acoustic guitar chord strums (Vanthan AMS 2021 stage warmth!)
            place(bus_pads, t0, synth_acoustic_chord(chord, BEAT * 2.4, 0.90 if climax else 0.80, 26.0), 0.72, rev=0.34)
            if not dream:
                place(bus_pads, t0 + BEAT * 2.0, synth_acoustic_chord(chord, BEAT * 2.0, 0.72, 20.0), 0.58, rev=0.32)
        else:
            place(bus_pads, t0 - 0.12, synth_mist_pad(chord, BEAT * 2.0, 0.82), 0.62, rev=0.44)
            place(bus_pads, t0 + BEAT * 2.0 - 0.12, synth_mist_pad(chord2, BEAT * 2.0, 0.85), 0.64, rev=0.44)
            place(bus_pads, t0, synth_acoustic_chord(chord, BEAT * 2.2, 0.84, 28.0), 0.70, rev=0.38)
            place(bus_pads, t0 + BEAT * 2.0, synth_acoustic_chord(chord2, BEAT * 2.2, 0.86, 26.0), 0.72, rev=0.38)

        # Kong Vong Thom ceremonial bronze gong strikes
        gong_vel = 1.00 if bar in (0, 6, 8) else 0.72 if bar in (2, 4) else 0.56
        place(bus_gongs, t0 + 0.004, synth_kong_vong(root, 3.0 if dream else 2.4, gong_vel),
              0.48 if bar in (0, 6) else 0.34, (bar % 3 - 1) * 0.22, rev=0.50)
        if bar in (4, 6, 8):
            place(bus_gongs, t0 + BEAT * 2.0, synth_kong_vong((root2 or root) + 12, 2.2, 0.62),
                  0.26, 0.26, rev=0.52)

        # Deep Vanthan modern sub-bass / 808 with melodic glides
        if dream:
            place(bus_bass, t0, synth_sub_808(sub_m, BEAT * 1.95, 0.88, glide_from=prev_sub), 0.96)
            place(bus_bass, t0 + BEAT * 2.0, synth_sub_808(43, BEAT * 1.95, 0.90, glide_from=sub_m), 0.96)
            prev_sub = 43
        elif buildup:
            place(bus_bass, t0, synth_sub_808(sub_m, BEAT * 1.9, 0.90, glide_from=prev_sub), 0.96)
            place(bus_bass, t0 + BEAT * 2.0, synth_sub_808(36, BEAT * 1.72, 0.98, glide_from=sub_m), 1.00)
            prev_sub = 36
        else:
            sub_hi = (root2 - 12) if root2 else sub_m
            place(bus_bass, t0, synth_sub_808(sub_m, BEAT * 1.42, 1.04 if climax else 0.95,
                                              glide_from=prev_sub if bar in (1, 6, 7) else None), 1.02)
            place(bus_bass, t0 + BEAT * 1.5, synth_sub_808(sub_m + 12 if bar in (6, 8) else sub_m,
                                                           BEAT * 0.45, 0.66), 0.86)
            if bar == 9:
                place(bus_bass, t0 + BEAT * 2.0, synth_sub_808(sub_hi, BEAT * 1.48, 0.98, glide_from=sub_m), 1.00)
            else:
                place(bus_bass, t0 + BEAT * 2.0, synth_sub_808(sub_hi, BEAT * 1.35, 0.92,
                                                               glide_from=sub_m if root2 else None), 0.96)
                place(bus_bass, t0 + BEAT * 3.5, synth_sub_808(sub_hi + 2, BEAT * 0.44, 0.70), 0.84)
            prev_sub = sub_hi

    # -------------------------------------------------------------------------
    # C. PERCUSSION ENSEMBLE: SKOR THOM + SAMPHOR + CHHING + LIVE SHAKER + RIM
    # -------------------------------------------------------------------------
    for bar in range(10):
        t0 = beat_t(bar * 4)
        dream = (bar == 4)
        buildup = (bar == 5)
        climax = (bar >= 6)
        intensity = 0.64 if dream else 0.86 if buildup else (1.08 if climax else 0.94)

        # 1) Authentic Khmer CHHING bronze finger cymbals
        if dream:
            for off, is_open, v in [(0.0, True, 0.76), (1.0, False, 0.74), (2.0, True, 0.80), (3.0, False, 0.76)]:
                place(bus_perc, t0 + off * BEAT, synth_chhing(is_open, v), 0.56, 0.28, rev=0.38)
        else:
            chhing_pat = [
                (0.0, True, 0.84), (0.5, False, 0.56),
                (1.0, False, 0.94), (1.5, True, 0.66),
                (2.0, True, 0.86), (2.5, False, 0.56),
                (3.0, False, 0.96), (3.5, True, 0.70),
            ]
            for off, is_open, v in chhing_pat:
                if (bar == 5 and off >= 3.75) or (bar == 9 and off >= 3.5):
                    continue  # Crisp breath hold before big Drop / Touchdown!
                swing = 0.009 if (off * 2) % 2 == 1 else 0.0
                place(bus_perc, t0 + off * BEAT + swing, synth_chhing(is_open, v * intensity),
                      0.54, 0.30 if is_open else 0.22, rev=0.28 if is_open else 0.14)

            # Live organic 16th-note bamboo shaker pocket during driving sections
            if bar in (2, 3, 6, 7, 8):
                for s_idx in range(16):
                    sh_v = [0.75, 0.35, 0.55, 0.42][s_idx % 4] * (0.95 if climax else 0.76)
                    place(bus_perc, t0 + s_idx * 0.25 * BEAT + (0.006 if s_idx % 2 else 0.0),
                          synth_shaker(sh_v), 0.42, -0.34 if s_idx % 2 else 0.34, rev=0.14)

        # 2) SKOR THOM big ceremonial drums + modern backbeat rim/clap
        if dream:
            place(bus_perc, t0, synth_skor_thom(60.0, 0.72), 0.58, 0.0, rev=0.36)
        elif buildup:
            # Accelerating Skor Thom roll through the barrel-roll spin -> short dramatic breath at 3.75!
            for off, v in [(0.0, 0.80), (1.0, 0.76), (2.0, 0.88), (2.5, 0.82), (3.0, 0.94), (3.35, 0.98)]:
                place(bus_perc, t0 + off * BEAT, synth_skor_thom(60.0 + off * 3.0, v), 0.78, 0.0, rev=0.24)
        else:
            hits = [(0.0, 1.02), (1.5, 0.78), (2.75, 0.82)] if bar % 2 == 0 else [(0.0, 0.98), (1.25, 0.64), (1.5, 0.76), (2.5, 0.82)]
            if bar == 9:
                hits = [(0.0, 0.98), (1.5, 0.82), (2.0, 0.90), (2.5, 0.90), (3.0, 0.98), (3.30, 0.84)]
            for off, v in hits:
                place(bus_perc, t0 + off * BEAT, synth_skor_thom(57.5 + RNG.uniform(-1.2, 1.2), v * intensity),
                      0.88, 0.0, rev=0.20)

            if bar != 9:
                place(bus_perc, t0 + 1.0 * BEAT, synth_rim_snap(0.88 * intensity), 0.62, 0.08, rev=0.22)
                place(bus_perc, t0 + 3.0 * BEAT, synth_rim_snap(0.96 * intensity), 0.64, -0.06, rev=0.22)
            else:
                place(bus_perc, t0 + 1.0 * BEAT, synth_rim_snap(0.90), 0.62, 0.08, rev=0.22)

        # 3) SAMPHOR hand drum conversation
        if dream:
            sam_pat = [(0.5, "teung", 0.56), (1.5, "ting", 0.52), (2.5, "teung", 0.60), (3.5, "tup", 0.54)]
        elif buildup:
            sam_pat = [
                (0.5, "teung", 0.66), (1.0, "ting", 0.76), (1.25, "tup", 0.72), (1.5, "teung", 0.82),
                (2.0, "ting", 0.86), (2.25, "teung", 0.80), (2.5, "ting", 0.90), (2.75, "tup", 0.86),
                (3.0, "teung", 0.94), (3.25, "ting", 0.96), (3.50, "tup", 1.00),
            ]
        elif bar == 9:
            sam_pat = [
                (0.5, "teung", 0.76), (1.0, "tup", 0.86), (1.75, "ting", 0.80),
                (2.25, "teung", 0.88), (2.75, "ting", 0.92), (3.25, "tup", 0.96), (3.48, "teung", 1.00),
            ]
        else:
            sam_pat = [
                (0.50, "ting", 0.72), (0.75, "teung", 0.78), (1.00, "tup", 0.90),
                (1.75, "ting", 0.68), (2.25, "teung", 0.82), (2.50, "ting", 0.74),
                (3.00, "tup", 0.92), (3.50, "teung", 0.76), (3.75, "ting", 0.80),
            ]
        for off, kind, v in sam_pat:
            pan = -0.24 if kind == "teung" else (0.20 if kind == "ting" else -0.05)
            place(bus_perc, t0 + off * BEAT + RNG.uniform(-0.003, 0.003),
                  synth_samphor(kind, v * intensity), 0.62, pan, rev=0.20)

    # -------------------------------------------------------------------------
    # D. CHAPEI DANG VENG (ចាប៉ីដងវែង): FRONT-AND-CENTER HYPNOTIC VANTHAN RIFF!
    # -------------------------------------------------------------------------
    chapei_bars = {
        0: [
            # Bar 0 SPOTLIGHT: Iconic funky/hypnotic Chapei riff owns the launch!
            (0.00, 50, 0.95, 1.00, 0.0, True),    # D3 drone
            (0.50, 57, 0.65, 0.92, -2.0, False),  # G->A slide!
            (1.00, 62, 0.75, 0.98, 0.0, False),   # D4
            (1.50, 65, 0.55, 0.92, -2.0, False),  # Eb->F Khmer inflection!
            (2.00, 62, 0.70, 0.94, 0.0, False),   # D4
            (2.50, 60, 0.55, 0.88, 0.0, False),   # C4
            (3.00, 57, 0.75, 0.94, -2.0, False),  # G->A slide!
            (3.50, 53, 0.55, 0.86, 0.0, False),   # F3
        ],
        1: [
            (0.00, 46, 1.05, 0.96, 0.0, True),    # Bb2
            (0.50, 53, 0.65, 0.86, 0.0, False),   # F3
            (1.00, 57, 0.75, 0.92, -2.0, False),  # A3 slide
            (1.50, 62, 0.70, 0.92, 0.0, False),   # D4
            (2.00, 60, 0.75, 0.86, 0.0, False),   # C4
            (2.50, 57, 0.65, 0.84, 0.0, False),   # A3
            (3.00, 55, 0.70, 0.88, 0.0, False),   # G3
            (3.50, 53, 0.60, 0.82, 0.0, False),   # F3
        ],
        2: [
            (0.00, 48, 0.95, 0.98, 0.0, True),    # C3
            (0.50, 55, 0.65, 0.88, -2.0, False),  # G3 slide
            (1.00, 60, 0.75, 0.94, 0.0, False),   # C4
            (1.50, 62, 0.65, 0.92, -2.0, False),  # D4 slide!
            (2.00, 60, 0.70, 0.88, 0.0, False),   # C4
            (2.50, 57, 0.65, 0.86, 0.0, False),   # A3
            (3.00, 55, 0.70, 0.88, 0.0, False),   # G3
            (3.50, 57, 0.58, 0.88, 0.0, False),   # A3
        ],
        3: [
            (0.00, 45, 0.95, 0.94, 0.0, True),
            (0.50, 52, 0.60, 0.80, 0.0, False),
            (1.00, 57, 0.70, 0.92, -2.0, False),
            (1.50, 60, 0.60, 0.88, 0.0, False),
            (2.00, 50, 1.05, 0.98, 0.0, True),
            (2.50, 57, 0.65, 0.88, 0.0, False),
            (3.00, 62, 0.70, 0.94, -2.0, False),
            (3.50, 65, 0.65, 0.92, 0.0, False),
        ],
        4: [
            # Intimate lyrical Chapei plucks in Bar 4 Dream Breakdown
            (0.00, 53, 1.40, 0.84, 0.0, True),
            (1.00, 60, 1.10, 0.82, -2.0, False),
            (2.00, 55, 1.40, 0.86, 0.0, True),
            (3.00, 62, 1.10, 0.84, -2.0, False),
        ],
        5: [
            (0.00, 45, 0.95, 0.88, 0.0, True),
            (0.75, 57, 0.65, 0.84, -2.0, False),
            (1.50, 60, 0.65, 0.88, 0.0, False),
            (2.00, 48, 0.95, 0.94, 0.0, True),
            (2.50, 55, 0.60, 0.88, 0.0, False),
            (3.00, 60, 0.65, 0.94, -2.0, False),
            (3.50, 62, 0.45, 0.98, 0.0, False),
        ],
    }
    chapei_bars[6] = [(o, m, d, min(1.0, v * 1.04), sl, dr) for (o, m, d, v, sl, dr) in chapei_bars[0]]
    chapei_bars[7] = [(o, m, d, min(1.0, v * 1.04), sl, dr) for (o, m, d, v, sl, dr) in chapei_bars[1]]
    chapei_bars[8] = [
        (0.00, 55, 0.95, 0.96, 0.0, True),
        (0.50, 62, 0.65, 0.90, -2.0, False),
        (1.00, 65, 0.75, 0.96, 0.0, False),
        (1.50, 62, 0.60, 0.88, 0.0, False),
        (2.00, 48, 1.00, 0.96, 0.0, True),
        (2.50, 60, 0.65, 0.92, -2.0, False),
        (3.00, 62, 0.70, 0.96, 0.0, False),
        (3.50, 65, 0.65, 0.94, 0.0, False),
    ]
    chapei_bars[9] = [
        (0.00, 46, 0.95, 0.98, 0.0, True),
        (0.50, 57, 0.65, 0.92, -2.0, False),
        (1.00, 62, 0.75, 0.96, 0.0, False),
        (1.50, 65, 0.65, 0.94, 0.0, False),
        (2.00, 45, 0.95, 0.98, 0.0, True),
        (2.50, 57, 0.65, 0.94, 0.0, False),
        (3.00, 60, 0.65, 0.98, -2.0, False),
    ]

    for bar, evs in chapei_bars.items():
        t0 = beat_t(bar * 4)
        boost = 1.15 if bar in (0, 6) else 1.0
        for off, m, dur, vel, slide, is_drone in evs:
            t_ev = t0 + off * BEAT + RNG.uniform(-0.003, 0.003)
            sig = synth_chapei(m, dur, vel, slide_semi=slide, slide_ms=70.0, drone=is_drone)
            place(bus_chapei, t_ev, sig, gain=(0.64 if is_drone else 0.58) * boost,
                  pan=-0.26 if not is_drone else -0.18, rev=0.26, dly=0.12)

    # -------------------------------------------------------------------------
    # E. RONEAT EK (រនាតឯក): SPARKLING OCTAVE-DOUBLED BAMBOO XYLOPHONE
    # -------------------------------------------------------------------------
    roneat_bars = {
        0: [(0.0, 74, 0.94), (0.75, 77, 0.78), (1.5, 81, 0.96), (2.25, 79, 0.78), (2.75, 77, 0.82), (3.5, 74, 0.86)],
        1: [(0.0, 77, 0.92), (0.5, 74, 0.74), (1.0, 72, 0.80), (1.5, 74, 0.86), (2.5, 77, 0.88), (3.0, 79, 0.80), (3.5, 81, 0.90)],
        2: [(0.0, 79, 0.94), (0.5, 81, 0.80), (1.0, 84, 0.96), (1.5, 81, 0.80), (2.0, 79, 0.90), (2.5, 77, 0.78), (3.0, 74, 0.86), (3.5, 72, 0.76)],
        3: [(0.0, 72, 0.88), (0.5, 74, 0.76), (1.0, 77, 0.88), (2.0, 74, 0.92), (2.5, 77, 0.82), (3.0, 79, 0.86), (3.5, 81, 0.94)],
        4: [(0.0, 81, 0.74), (1.5, 79, 0.64), (2.0, 77, 0.72), (3.25, 74, 0.66)],
        # Bar 5: Dazzling Pinpeat upward cascade synced to 15.59s barrel-roll spin!
        5: [
            (0.00, 72, 0.76), (0.50, 74, 0.80),
            (1.00, 69, 0.86), (1.25, 72, 0.88), (1.50, 74, 0.92), (1.75, 77, 0.94),
            (2.00, 79, 0.96), (2.25, 81, 0.98), (2.50, 84, 1.00), (2.75, 86, 1.02),
            (3.00, 84, 0.94), (3.25, 81, 0.94), (3.50, 79, 0.98),
        ],
        6: [(0.0, 86, 1.00), (0.5, 84, 0.82), (1.0, 81, 0.94), (1.5, 79, 0.82), (2.0, 77, 0.96), (2.5, 79, 0.84), (3.0, 81, 0.92), (3.5, 77, 0.86)],
        7: [(0.0, 74, 0.96), (0.5, 77, 0.84), (1.0, 81, 0.96), (1.5, 84, 0.88), (2.0, 81, 0.94), (2.5, 79, 0.82), (3.0, 77, 0.88), (3.5, 74, 0.84)],
        8: [(0.0, 79, 0.96), (0.5, 81, 0.86), (1.0, 86, 1.00), (1.5, 84, 0.88), (2.0, 81, 0.96), (2.5, 84, 0.90), (3.0, 86, 1.00), (3.5, 89, 1.02)],
        9: [
            (0.00, 86, 0.98), (0.50, 84, 0.90), (1.00, 81, 0.96), (1.50, 79, 0.88),
            (2.00, 81, 0.96), (2.25, 79, 0.88), (2.50, 77, 0.92), (2.75, 74, 0.90),
            (3.00, 72, 0.94), (3.25, 74, 0.96), (3.50, 77, 0.98),
        ],
    }
    for bar, notes in roneat_bars.items():
        t0 = beat_t(bar * 4)
        hard = 0.28 if bar == 4 else (0.58 if bar >= 5 else 0.44)
        for off, m, v in notes:
            pan = -0.14 + (m - 76) * 0.018
            add_roneat_octave(t0 + off * BEAT + RNG.uniform(-0.003, 0.003), m, v, pan=pan, hard=hard)

    # -------------------------------------------------------------------------
    # F. KHIM (ឃឹម): SPARKLING PAIRED-STRING DULCIMER & VANTHAN TREMOLOS!
    # -------------------------------------------------------------------------
    khim_arp = {
        0: [(0.25, 81), (0.75, 77), (1.25, 74), (2.0, 81), (2.5, 84), (3.0, 81), (3.5, 77)],
        1: [(0.0, 74), (0.5, 77), (1.0, 81), (1.5, 86), (2.0, 81), (2.5, 77), (3.0, 74), (3.5, 77)],
        2: [(0.25, 79), (0.75, 84), (1.25, 86), (1.75, 84), (2.25, 79), (2.75, 76), (3.25, 79), (3.75, 81)],
        3: [(0.25, 81), (0.75, 79), (1.25, 76), (2.0, 74), (2.5, 77), (3.0, 81), (3.5, 86)],
        4: [(0.0, 81), (0.5, 84), (1.0, 86), (1.5, 84), (2.0, 81), (2.5, 79), (3.0, 77), (3.5, 81)],
        6: [(0.25, 81), (0.50, 86), (1.25, 84), (1.75, 81), (2.25, 77), (2.75, 81), (3.25, 86), (3.75, 84)],
        7: [(0.25, 86), (0.75, 81), (1.25, 77), (1.75, 81), (2.25, 86), (2.75, 89), (3.25, 86), (3.75, 81)],
        8: [(0.25, 86), (0.75, 89), (1.25, 86), (1.75, 81), (2.25, 84), (2.75, 86), (3.25, 89), (3.75, 93)],
    }
    for bar, notes in khim_arp.items():
        t0 = beat_t(bar * 4)
        g_bar = 0.42 if bar == 4 else (0.46 if bar >= 6 else 0.40)
        for idx, (off, m) in enumerate(notes):
            v = 0.92 if idx % 2 == 0 else 0.76
            pan = 0.28 + 0.12 * math.sin(idx * 1.1)
            place(bus_khim, t0 + off * BEAT + RNG.uniform(-0.0025, 0.0025),
                  synth_khim(m, 1.35, v), g_bar, pan, rev=0.40, dly=0.22)

    # Signature Khim alternating-mallet tremolos!
    add_khim_tremolo(beat_t(21.5), beat_t(23.70), 81, 0.48, 1.00, pan=0.30, rate_hz=14.5, rev=0.44, dly=0.24)
    add_khim_tremolo(beat_t(36.0), beat_t(37.9), 86, 0.70, 0.94, pan=0.28, rate_hz=14.5, rev=0.46, dly=0.22)
    add_khim_tremolo(beat_t(38.0), beat_t(39.50), 81, 0.78, 1.00, pan=0.32, rate_hz=15.5, rev=0.48, dly=0.24)

    # -------------------------------------------------------------------------
    # G. KHLOY (ខ្លុយ) & TRO SAU (ទ្រសោ): BREATHING CALL-AND-RESPONSE MELODY!
    #    Warm natural range (D4–C6), generous breaths so Chapei & Khim shine!
    # -------------------------------------------------------------------------

    # Bar 0: Khloy & Tro REST on the launch so Chapei + Roneat + Skor Thom hit with pure power!
    # Bar 1-2: Khloy bamboo flute glides in gracefully as Hanuman dives over the sunlit grass!
    synth_khloy_phrase([
        (beat_t(4.0),  BEAT * 1.35, 74, 0.88, -2.0),  # D5 warm scoop on Bbmaj7 dive!
        (beat_t(5.5),  BEAT * 0.48, 77, 0.82, 0.0),   # F5
        (beat_t(6.0),  BEAT * 0.95, 79, 0.90, 0.0),   # G5
        (beat_t(7.0),  BEAT * 0.80, 77, 0.82, 0.0),   # F5 (breath!)
    ], pan=0.10, gain=0.48, rev=0.56, dly=0.28)

    synth_khloy_phrase([
        (beat_t(8.5),  BEAT * 0.95, 79, 0.90, -1.5),  # G5 (Low Pass #1!)
        (beat_t(9.5),  BEAT * 0.48, 77, 0.80, 0.0),   # F5
        (beat_t(10.0), BEAT * 0.90, 74, 0.86, 0.0),   # D5
        (beat_t(11.0), BEAT * 0.75, 72, 0.78, 0.0),   # C5 (breath before Tro enters!)
    ], pan=0.10, gain=0.46, rev=0.56, dly=0.28)

    # Bar 3-4: TRO SAU soulful entrance on Pull-up Climb -> Dream Hero Close-Up!
    synth_tro_phrase([
        (beat_t(12.0), BEAT * 0.90, 69, 0.86, -2.0),  # A4 soulful bowed scoop
        (beat_t(13.0), BEAT * 0.90, 72, 0.90, 0.0),   # C5
        (beat_t(14.0), BEAT * 0.95, 74, 0.95, 0.0),   # D5
        (beat_t(15.0), BEAT * 0.85, 77, 0.96, 0.0),   # F5 rising skyward!
    ], pan=-0.12, gain=0.46, rev=0.54, dly=0.22)

    # Bar 4 Dream Breakdown: Intimate Tro Sau statement -> Khloy delicate mountain answer!
    synth_tro_phrase([
        (beat_t(16.0), BEAT * 1.75, 81, 0.96, -1.5),  # A5 Hero Close-Up!
        (beat_t(17.8), BEAT * 0.55, 79, 0.84, 0.0),   # G5
        (beat_t(18.4), BEAT * 1.30, 77, 0.88, 0.0),   # F5 tender fade
    ], pan=-0.12, gain=0.48, rev=0.58, dly=0.24)

    synth_khloy_phrase([
        (beat_t(19.5), BEAT * 0.90, 81, 0.82, -2.0),  # A5 airy call
        (beat_t(20.5), BEAT * 0.95, 79, 0.86, 0.0),   # G5
        (beat_t(21.5), BEAT * 1.15, 76, 0.84, 0.0),   # E5 longing over barrel roll!
        (beat_t(22.7), BEAT * 0.85, 79, 0.90, 0.0),   # G5 -> lead into Drop!
    ], pan=0.14, gain=0.46, rev=0.62, dly=0.34)

    # Bars 6-7 (Low Pass #2 Climax Drop): TRO SAU leads passionately while Chapei & Roneat drive!
    synth_tro_phrase([
        (beat_t(24.0), BEAT * 1.35, 74, 0.98, -2.0),  # D5 heroic arrival!
        (beat_t(25.5), BEAT * 0.48, 77, 0.88, 0.0),   # F5
        (beat_t(26.0), BEAT * 0.90, 79, 0.94, 0.0),   # G5
        (beat_t(27.0), BEAT * 0.80, 81, 0.96, 0.0),   # A5 (breath!)
    ], pan=-0.10, gain=0.50, rev=0.52, dly=0.22)

    # Bar 7: Khloy answers Tro Sau across the valley!
    synth_khloy_phrase([
        (beat_t(28.0), BEAT * 1.35, 77, 0.92, -1.5),  # F5 warm sweep
        (beat_t(29.5), BEAT * 0.48, 81, 0.88, 0.0),   # A5
        (beat_t(30.0), BEAT * 0.92, 84, 0.94, 0.0),   # C6 radiant peak!
        (beat_t(31.0), BEAT * 0.80, 81, 0.86, 0.0),   # A5
    ], pan=0.12, gain=0.48, rev=0.56, dly=0.30)

    # Bars 8-9 (Final Skyward Ascent & Summit Flip): TRO SAU + KHLOY unite in luminous harmony!
    synth_tro_phrase([
        (beat_t(32.0), BEAT * 1.35, 79, 0.96, -1.5),  # G5 soaring ascent!
        (beat_t(33.5), BEAT * 0.48, 81, 0.92, 0.0),   # A5
        (beat_t(34.0), BEAT * 0.95, 84, 0.98, 0.0),   # C6
        (beat_t(35.0), BEAT * 0.85, 81, 0.94, 0.0),   # A5
        (beat_t(36.0), BEAT * 1.35, 77, 0.94, 0.0),   # F5 (Peak Flip!)
        (beat_t(37.5), BEAT * 0.48, 79, 0.88, 0.0),   # G5
        (beat_t(38.0), BEAT * 1.45, 76, 0.92, 0.0),   # E5 poignant Khmer cadence -> D5
    ], pan=-0.12, gain=0.48, rev=0.54, dly=0.24)

    synth_khloy_phrase([
        (beat_t(34.0), BEAT * 0.95, 84, 0.82, -2.0),  # C6 octave-5th sky lift
        (beat_t(35.0), BEAT * 0.85, 86, 0.88, 0.0),   # D6 SINGLE radiant apex!
        (beat_t(36.0), BEAT * 1.35, 81, 0.86, 0.0),   # A5 warm descent
        (beat_t(37.5), BEAT * 0.48, 79, 0.82, 0.0),   # G5
        (beat_t(38.0), BEAT * 1.40, 81, 0.86, 0.0),   # A5 suspended 5th -> D5!
    ], pan=0.14, gain=0.44, rev=0.60, dly=0.32)

    # -------------------------------------------------------------------------
    # H. CODA (28.266s - 30.000s, Bar 10): SUMMIT TOUCHDOWN & SACRED RESOLUTION
    # -------------------------------------------------------------------------
    t_land = T_LAND
    place(bus_perc, t_land, synth_skor_thom(54.0, 1.18), 1.00, 0.0, rev=0.44)
    place(bus_bass, t_land + 0.008, synth_sub_808(38, 1.72, 1.08), 1.06)
    place(bus_gongs, t_land, synth_kong_vong(50, 2.2, 1.12), 0.70, 0.0, rev=0.62)
    place(bus_gongs, t_land + 0.018, synth_kong_vong(62, 2.0, 0.76), 0.38, 0.20, rev=0.64)
    place(bus_gongs, t_land + 0.032, synth_kong_vong(57, 1.9, 0.54), 0.28, -0.22, rev=0.64)
    place(bus_pads, t_land - 0.06, synth_mist_pad([50, 57, 62, 64, 69], 1.7, 0.88), 0.68, rev=0.48)
    place(bus_pads, t_land, synth_acoustic_chord([50, 57, 62, 64, 69], 1.75, 0.92, 24.0), 0.76, rev=0.42)
    place(bus_chapei, t_land + 0.008, synth_chapei(50, 1.72, 1.00, drone=True), 0.68, -0.20, rev=0.42)
    add_roneat_octave(t_land + 0.005, 74, 0.98, pan=-0.12, hard=0.42, rev=0.46)

    # Crystalline Khim descending blessing arpeggio into mountain stillness
    for k, (dt, m, v) in enumerate([
        (0.06, 86, 0.90), (0.19, 81, 0.84), (0.33, 77, 0.78),
        (0.49, 74, 0.76), (0.68, 69, 0.64),
    ]):
        place(bus_khim, t_land + dt, synth_khim(m, 1.35, v), 0.46, 0.28 - k * 0.12, rev=0.54, dly=0.30)

    place(bus_perc, t_land + 0.02, synth_chhing(True, 1.00), 0.66, 0.22, rev=0.56)
    synth_khloy_phrase([(t_land + 0.06, 1.34, 74, 0.84, -1.2)], pan=0.06, gain=0.48, rev=0.64, dly=0.34)
    synth_tro_phrase([(t_land + 0.06, 1.28, 74, 0.78, -1.0)], pan=-0.08, gain=0.38, rev=0.60, dly=0.26)


# =============================================================================
# 4. STUDIO MIXING, STEREO SPACE & MASTERING
# =============================================================================

def render_master() -> None:
    compose()

    # 1) Musical stereo dotted-8th / quarter-note ping-pong echo
    dly_l = round(BEAT * 0.75 * SR)
    dly_r = round(BEAT * 1.00 * SR)
    delay_out = np.zeros((2, N), dtype=np.float64)
    src_dly = lowpass(highpass(bus_delay_send, 280.0), 4400.0)
    cur_l, cur_r = src_dly[0].copy(), src_dly[1].copy()
    for g in (0.32, 0.15, 0.07):
        nxt_l = np.zeros(N, dtype=np.float64)
        nxt_r = np.zeros(N, dtype=np.float64)
        nxt_l[dly_l:] = cur_r[:-dly_l] * g
        nxt_r[dly_r:] = cur_l[:-dly_r] * g
        delay_out[0] += nxt_l
        delay_out[1] += nxt_r
        cur_l, cur_r = lowpass(nxt_l, 3200.0), lowpass(nxt_r, 3200.0)

    # 2) Lush stereo temple/mountain hall convolution reverb (clean low-cut at 180 Hz)
    rev_in = highpass(bus_reverb_send + delay_out * 0.30, 180.0)
    reverb_out = np.zeros((2, N), dtype=np.float64)
    ir_t = timeline(2.5)
    for ch in (0, 1):
        ir_lo = noise_band(len(ir_t), 190, 1750) * np.exp(-ir_t * 2.25)
        ir_hi = noise_band(len(ir_t), 1500, 5400) * np.exp(-ir_t * 4.0)
        ir = (ir_lo * 0.70 + ir_hi * 0.32) * attack(ir_t, 0.030)
        ir[:round(0.022 * SR)] = 0.0
        for sec, lvl in [(0.026, 0.28), (0.052, 0.20), (0.088, 0.15), (0.138, 0.10)]:
            ir[round((sec + ch * 0.008) * SR)] += lvl
        ir /= max(1.0, np.sqrt(np.sum(ir * ir)))
        reverb_out[ch] = fftconvolve(rev_in[ch], ir)[:N]

    # 3) Clean bus EQ & musical sidechain pocket on main downbeats
    T = timeline(DUR)
    duck = np.ones(N, dtype=np.float64)
    for bar in range(11):
        if bar == 4:
            continue
        at = beat_t(bar * 4)
        duck *= 1.0 - 0.22 * gauss(T, at + 0.042, 0.068)

    b_leads = highpass(bus_khloy + bus_tro, 190.0)
    b_chapei = highpass(bus_chapei, 95.0)
    b_khim_roneat = highpass(bus_khim + bus_roneat, 130.0)
    b_gongs = highpass(bus_gongs, 60.0)
    b_perc = highpass(bus_perc, 32.0)
    b_bass = lowpass(highpass(bus_bass, 28.0), 270.0) * duck
    b_pads = lowpass(highpass(bus_pads, 115.0), 3200.0) * duck
    b_air = highpass(bus_air, 55.0)
    b_space = highpass(reverb_out * 0.46 + delay_out * 0.30, 160.0)

    # Studio bus balance — Chapei, Khim, Roneat Ek & soaring Khloy/Tro Sau in lush harmony!
    mix = (
        b_chapei * 1.26
        + b_khim_roneat * 1.16
        + b_leads * 1.12
        + b_gongs * 1.04
        + b_perc * 1.04
        + b_bass * 1.02
        + b_pads * 0.68
        + b_air * 0.98
        + b_space * 0.88
    )
    mix = bandpass(mix, 28.0, 18500.0, order=2)

    # Calibrated warm mastering stage (target RMS ~0.185 / -14.6 dBFS, peak ~ -1.5 dBFS)
    gain = 0.70
    for _ in range(10):
        out = np.tanh(mix * gain)
        rms = float(np.sqrt(np.mean(out * out)))
        gain *= 0.192 / max(rms, 1e-8)

    out = np.tanh(mix * gain) * 0.94
    # Clean fade-in (12ms) and regal coda fade-out (300ms) to exact 30.000s
    fade = np.clip(T / 0.012, 0.0, 1.0) * (np.clip((DUR - T) / 0.30, 0.0, 1.0) ** 1.25)
    out *= fade

    peak_val = float(np.max(np.abs(out)))
    rms_val = float(np.sqrt(np.mean(out * out)))
    print(
        f"Rendered score_vanthan.wav (v3 final) | duration={DUR:.3f}s | "
        f"peak={peak_val:.4f} ({20*math.log10(peak_val+1e-9):.2f} dBFS) | "
        f"RMS={rms_val:.4f} ({20*math.log10(rms_val+1e-9):.2f} dBFS) | drive_gain={gain:.3f}"
    )

    wav_path = OUT_DIR / "score_vanthan.wav"
    write(wav_path, SR, np.int16(np.clip(out.T, -1.0, 1.0) * 32767))

    stems = {
        "01_khmer_leads_khloy_tro.wav": b_leads * 1.12,
        "02_khmer_plucked_mallets_chapei_khim_roneat.wav": b_chapei * 1.26 + b_khim_roneat * 1.16,
        "03_percussion_gongs_sub_bass.wav": b_perc * 1.04 + b_gongs * 1.04 + b_bass * 1.02,
        "04_acoustic_chords_air_space.wav": b_pads * 0.68 + b_air * 0.98 + b_space * 0.88,
    }
    for name, st in stems.items():
        st_out = np.tanh(st * gain) * 0.94 * fade
        write(STEM_DIR / name, SR, np.int16(np.clip(st_out.T, -1.0, 1.0) * 32767))


if __name__ == "__main__":
    render_master()
