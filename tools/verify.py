"""Check the exact decoded timebase, image statistics and both channels of the mix."""

from pathlib import Path
import os, subprocess, argparse
import cv2, numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("movie", type=Path)
parser.add_argument("--fps", default=60, type=int)
parser.add_argument("--width", default=1920, type=int)
args = parser.parse_args()
path = args.movie
cv2.setNumThreads(1)
video = cv2.VideoCapture(str(path))
assert video.isOpened()
fps = video.get(cv2.CAP_PROP_FPS)
length = int(video.get(cv2.CAP_PROP_FRAME_COUNT))
print(
    "fps",
    fps,
    "frames",
    length,
    "duration",
    length / fps,
    "megabytes",
    round(path.stat().st_size * 1.0e-6, 2),
    flush=True,
)
assert abs(fps - args.fps) < 0.0001 and length == args.fps * 30
frames = []
prev = None
delta = []
while True:
    ok, x = video.read()
    if not ok:
        break
    assert x.shape == (args.width * 9 // 16, args.width, 3), x.shape
    y = cv2.resize(x, (160, 90), interpolation=cv2.INTER_AREA).astype(np.float32)
    frames.append((float(y.mean()), float(y.std())))
    if prev is not None:
        delta.append(np.abs(y - prev).mean())
    prev = y

video.release()
assert len(frames) == length
print(
    "light range",
    np.min(frames, axis=0),
    np.max(frames, axis=0),
    "frame changes",
    np.percentile(delta, [0, 25, 50, 75, 100]),
)
print("maximum frame change times", np.argsort(delta)[-9:] / fps, flush=True)
assert np.min(frames, axis=0)[1] > 8
assert np.min(frames, axis=0)[0] > 15 and np.max(frames, axis=0)[0] < 250
assert max(delta) < 85
src = path.read_bytes()
assert src.find(b"moov") < src.find(b"mdat")
del src
import shutil

ffmpeg = os.getenv("FFMPEG") or shutil.which("ffmpeg")
if not ffmpeg:
    import imageio_ffmpeg

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
r = subprocess.run(
    [
        ffmpeg,
        "-loglevel",
        "error",
        "-i",
        str(path),
        "-map",
        "0:a:0",
        "-acodec",
        "pcm_f32le",
        "-ar",
        "48000",
        "-f",
        "f32le",
        "-",
    ],
    check=True,
    capture_output=True,
)
snd = np.frombuffer(r.stdout, np.float32).reshape(-1, 2)
print("audio sample count", len(snd), "RMS", snd.std(0), "peaks", np.abs(snd).max(0))
assert (
    abs(len(snd) - 48000 * 30) < 2048
    and np.min(snd.std(0)) > 0.04
    and np.max(np.abs(snd)) < 1.0
)
assert (
    np.std(snd[: len(snd) // 48000 * 48000].reshape(-1, 48000, 2), axis=1).min() > 0.015
)
print("audio and video checks passed")
