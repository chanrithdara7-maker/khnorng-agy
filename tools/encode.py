"""Mux the score and selected progressive frames, preserving a 30-second timebase."""

from pathlib import Path
import argparse, subprocess, os, shutil

parser = argparse.ArgumentParser()
parser.add_argument("--fps", type=int, default=60)
parser.add_argument(
    "--rate", type=int, default=60, help="Sampling rate of the image sequence"
)
parser.add_argument("--width", type=int, default=1920)
parser.add_argument("--directory", default="render/frames")
parser.add_argument("--output", default="dist/Hanuman-Khnorng-Phsar.mp4")
parser.add_argument("--crf", type=int, default=16)
parser.add_argument("--preset", default="medium")
parser.add_argument("--maxrate", type=int, default=32, help="Mbps")
cfg = parser.parse_args()


def encoder():
    if "FFMPEG" in os.environ:
        return os.environ["FFMPEG"]
    if Path("ffmpeg").is_file():
        return str(Path("ffmpeg").absolute())
    if shutil.which("ffmpeg"):
        return "ffmpeg"
    import imageio_ffmpeg

    return imageio_ffmpeg.get_ffmpeg_exe()


assert cfg.rate % cfg.fps == 0 and cfg.width % 32 == 0
path = Path(cfg.directory)
output = Path(cfg.output)
output.parent.mkdir(exist_ok=True, parents=True)
indexes = range(0, cfg.rate * 30, cfg.rate // cfg.fps)
files = [path / f"{i:05d}.png" for i in indexes]
missing = [f for f in files if not f.is_file()]
if missing:
    raise SystemExit(f"{len(missing)} missing frames. First: {missing[0]}")
print(len(files), "input frames", flush=True)
# A temporary sequence of links avoids a second copy of the images.
links = Path("render") / f"links{cfg.fps}-{cfg.width}"
links.mkdir(exist_ok=True, parents=True)
for j, file in enumerate(files):
    link = links / f"{j:05d}.png"
    if link.is_symlink():
        link.unlink()
    link.symlink_to(file.absolute())
tmp = output.with_suffix(".working.mp4")
vf = f"scale={cfg.width}:-2:flags=lanczos+accurate_rnd+full_chroma_int:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1"
cmd = [
    encoder(),
    "-hide_banner",
    "-nostdin",
    "-y",
    "-loglevel",
    "warning",
    "-stats",
    "-framerate",
    str(cfg.fps),
    "-threads",
    "2",
    "-i",
    str(links / "%05d.png"),
    "-i",
    "assets/score.wav",
    "-map",
    "0:v:0",
    "-map",
    "1:a:0",
    "-t",
    "30",
    "-vf",
    vf,
    "-c:v",
    "libx264",
    "-threads",
    "2",
    "-preset",
    cfg.preset,
    "-profile:v",
    "high",
    "-crf",
    str(cfg.crf),
    "-maxrate",
    f"{cfg.maxrate}M",
    "-bufsize",
    f"{cfg.maxrate*2}M",
    "-g",
    str(cfg.fps * 2),
    "-pix_fmt",
    "yuv420p",
    "-color_range",
    "tv",
    "-colorspace",
    "bt709",
    "-color_trc",
    "bt709",
    "-color_primaries",
    "bt709",
    "-c:a",
    "aac",
    "-b:a",
    "256k" if cfg.width > 1280 else "192k",
    "-ar",
    "48000",
    "-movflags",
    "+faststart",
    "-metadata",
    "title=ហនុមាន · Hanuman at Khnorng Phsar",
    "-metadata",
    "comment=An original Three.js animation set in a stylized Cambodian mountain landscape.",
    str(tmp),
]
subprocess.run(cmd, check=True)
tmp.replace(output)
print(output, round(output.stat().st_size / 1000000, 2), "MB")
