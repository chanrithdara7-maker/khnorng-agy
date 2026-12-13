from playwright.sync_api import sync_playwright
from pathlib import Path
import time, base64, sys, os, argparse


def create(p, w, q=1):
    # Use desktop GL when available. Support a headless CPU fallback.
    options = [
        "--disable-dev-shm-usage",
        "--disable-background-timer-throttling",
        "--no-default-browser-check",
        "--disable-renderer-backgrounding",
        "--disable-backgrounding-occluded-windows",
    ]
    if sys.platform.startswith("linux") and os.getenv("DISPLAY"):
        options += [
            "--use-gl=angle",
            "--use-angle=gl",
            "--ignore-gpu-blocklist",
            "--ozone-platform=x11",
        ]
    elif sys.platform.startswith("linux"):
        options += ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
    b = p.chromium.launch(args=options)
    page = b.new_page(viewport={"width": w, "height": w * 9 // 16})
    page.on("console", lambda e: print("chrome", e.text[:2000], flush=True))
    page.on("pageerror", lambda e: print("ERROR", e, flush=True))
    page.goto(
        Path(os.getenv("HTML_FILE", "dist/Hanuman.html")).resolve().as_uri()
        + f"?offline=1&w={w}&q={q}"
        + os.getenv("EXTRA", ""),
        wait_until="load",
        timeout=120000,
    )
    page.wait_for_function("window.ready===true", timeout=120000)
    return b, page


def frame(page, t, png=False):
    data = page.evaluate(
        """([t,png])=>{draw(t);return document.querySelector("canvas").toDataURL(png?"image/png":"image/jpeg",.97).split(",")[1]}""",
        [t, png],
    )
    return base64.b64decode(data)


if __name__ == "__main__":
    Path("previews").mkdir(exist_ok=True)
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "t",
        nargs="*",
        type=float,
        default=[
            0.0,
            1.25,
            2.5,
            4.9,
            6.9,
            7.6,
            9.4,
            11.3,
            12.4,
            14.4,
            16.5,
            18.4,
            20.0,
            22.0,
            24.7,
            26.0,
            28.25,
            30.0,
        ],
    )
    parser.add_argument("-w", type=int, default=800)
    parser.add_argument("-q", type=int, default=1)
    parser.add_argument("-p", default="p")
    a = parser.parse_args()
    start = time.perf_counter()
    with sync_playwright() as pw:
        b, page = create(pw, a.w, a.q)
        print("setup", round(time.perf_counter() - start, 2), flush=True)
        for t in a.t:
            start = time.perf_counter()
            out = frame(page, t)
            print(
                t,
                "%0.3fs" % (time.perf_counter() - start),
                page.evaluate("stats()"),
                flush=True,
            )
            Path(f"previews/{a.p}{t:05.2f}.jpg").write_bytes(out)
        b.close()
