"""Smoke tests for the bundled offline film + 3D viewer."""

from playwright.sync_api import sync_playwright
from pathlib import Path
import sys

path = Path(sys.argv[1] if len(sys.argv) > 1 else "dist/Hanuman.html").resolve()
screens = Path("previews")
screens.mkdir(exist_ok=True)
errors = []


def log(err):
    print("error", err, flush=True)
    errors.append(str(err))


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        channel="chrome",
        headless=True,
        args=[
            "--no-sandbox",
            "--use-gl=angle",
            "--use-angle=gl",
            "--ignore-gpu-blocklist",
            "--ozone-platform=x11",
            "--disable-dev-shm-usage",
            "--autoplay-policy=no-user-gesture-required",
        ],
    )
    p = browser.new_page(viewport={"width": 1280, "height": 720}, accept_downloads=True)
    p.on("pageerror", log)
    p.on("console", lambda msg: log(msg.text[:600]) if msg.type == "error" else None)
    p.set_default_timeout(90000)
    p.goto(path.as_uri())
    p.evaluate("document.fonts.ready")

    def snap(name):
        p.screenshot(path=screens / ("ui-" + name + ".jpg"), quality=92)

    def test(exp):
        assert p.evaluate(exp), exp
        print("PASS", exp, flush=True)

    def step(tag):
        p.locator("#" + tag).click()

    snap("cover")
    p.set_viewport_size({"width": 390, "height": 844})
    snap("mobile")
    p.set_viewport_size({"width": 720, "height": 420})
    snap("landscape")
    p.set_viewport_size({"width": 1280, "height": 720})
    if len(sys.argv) > 2 and sys.argv[2] == "--poster":
        browser.close()
        sys.exit()
    step("playFilm")
    p.wait_for_function("!film.paused && film.currentTime>0.25")
    p.keyboard.press("Space")
    test("film.paused && !film.hidden")
    snap("playing")
    p.keyboard.press("m")
    test("document.querySelector('#sound').getAttribute('aria-label')==='Unmute'")
    p.keyboard.press("ArrowRight")
    p.wait_for_function("film.currentTime>1 && !film.seeking")
    test("Math.abs(film.duration-30)<0.1")
    step("mode")
    p.wait_for_function("window.ready && !view.hidden")
    p.wait_for_timeout(800)
    snap("orbit-start")
    p.mouse.move(780, 314)
    p.mouse.down()
    p.mouse.move(533, 281)
    p.mouse.up()
    p.mouse.wheel(0, -140)
    p.wait_for_timeout(350)
    snap("orbit")
    test("!document.querySelector('#recenter').hidden && film.paused")
    p.keyboard.press("r")
    p.keyboard.press("End")
    p.wait_for_timeout(300)
    test("Number(document.querySelector('#scrub').value)>29.9")
    snap("end")
    with p.expect_download() as download:
        step("save")
    print("download", download.value.suggested_filename, flush=True)
    step("mode")
    p.wait_for_function("!film.hidden && !film.paused && film.currentTime<10")
    p.keyboard.press("Escape")
    test("!document.querySelector('#titleCard').hidden && film.paused")
    step("explore")
    p.wait_for_function("!view.hidden")
    p.keyboard.press("Space")
    p.wait_for_timeout(450)
    test("document.querySelector('#toggle').getAttribute('aria-label')==='Pause'")
    p.keyboard.press("Space")
    test("document.querySelector('#toggle').getAttribute('aria-label')==='Play'")
    browser.close()
    assert not errors, errors
    print("finished", flush=True)
