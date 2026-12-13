"""End-to-end Playwright visual & gameplay verification for the Hanuman 3D Flight Game."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

root = Path(__file__).resolve().parent.parent
html_path = (root / (sys.argv[1] if len(sys.argv) > 1 else "index.html")).resolve()
out_dir = root / "previews"
out_dir.mkdir(exist_ok=True)
errors = []


def on_err(msg):
    print("ERROR:", msg, flush=True)
    errors.append(str(msg))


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
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.on("pageerror", on_err)
    page.on("console", lambda m: on_err(m.text[:600]) if m.type == "error" else None)
    page.set_default_timeout(90000)

    page.goto(html_path.as_uri())
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(300)

    def snap(name):
        p = out_dir / f"game-{name}.jpg"
        page.screenshot(path=p, quality=90)
        print("SNAP:", p.name, flush=True)

    # 1. Title screen (desktop & mobile)
    snap("01-title-desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(150)
    snap("02-title-mobile")
    page.set_viewport_size({"width": 1280, "height": 720})

    # Select Fast quality for snappy headless rendering & start Gate Flight
    page.select_option("#qualitySelect", "0")
    page.click("#btnPlay")
    page.wait_for_function("window.__game && window.__game.ready && window.__game.mode === 'gate'")
    page.wait_for_timeout(400)

    # 2. Step into active mid-air gate flight approaching Gate #2/#3
    page.evaluate("""() => {
      const g = window.__game;
      g.stepTest(3.2, { targetX: 0, targetY: 0 });
    }""")
    page.wait_for_timeout(120)
    snap("03-gate-flight")

    # 3. Trigger spin boost and pass through upcoming gates cleanly
    page.evaluate("""() => {
      const g = window.__game;
      for (let i = 0; i < 12; i++) {
        const nxt = g.flight.next;
        const inp = nxt ? { targetX: nxt.x, targetY: nxt.y } : { targetX: 0, targetY: 0 };
        if (i === 10) g.spin();
        g.stepTest(0.32, inp, i === 11);
      }
    }""")
    page.wait_for_timeout(120)
    snap("04-spin-and-combo")

    score_mid = page.evaluate("window.__game.flight.score")
    collected_mid = page.evaluate("window.__game.flight.collected")
    print(f"MID-FLIGHT: score={score_mid}, gates={collected_mid}", flush=True)
    assert collected_mid >= 2, f"Expected passing gates mid-flight, got {collected_mid}"

    # 4. Pause modal check
    page.keyboard.press("KeyP")
    page.wait_for_timeout(150)
    assert page.evaluate("!document.getElementById('pauseModal').hidden"), "Pause modal should open"
    page.click("#btnResume")
    page.wait_for_timeout(120)

    # 5. Complete full Gate Flight to summit & inspect 3-star Results screen
    page.evaluate("""() => {
      const g = window.__game;
      while (!g.flight.complete && g.flight.elapsed < 90) {
        const nxt = g.flight.next;
        const inp = nxt ? { targetX: nxt.x, targetY: nxt.y } : { targetX: 0, targetY: 0 };
        if (nxt && g.flight.flying && g.flight.recharge >= 1 && nxt.t - g.flight.t < 0.3) g.spin();
        g.stepTest(0.1, inp, false);
      }
      g.stepTest(0.016, { targetX: 0, targetY: 0 }, true);
    }""")
    page.wait_for_timeout(200)
    assert page.evaluate("!document.getElementById('resultModal').hidden"), "Results modal should show on finish"
    final_stats = page.evaluate("({score: __game.flight.score, collected: __game.flight.collected, perfect: __game.flight.perfect, tricks: __game.flight.tricks})")
    print("FINISH STATS:", final_stats, flush=True)
    snap("05-results")

    # 6. Switch to Free Flight mode & roam across Khnorng Phsar
    page.click("#btnResFree")
    page.wait_for_function("window.__game.mode === 'free'")
    page.evaluate("window.__game.stepTest(4.8, { x: 0.35, y: 0.15 })")
    page.wait_for_timeout(150)
    snap("06-free-flight")

    # 7. Return to Title & verify 3D Film mode
    page.keyboard.press("Escape")
    page.click("#btnPauseHome")
    page.wait_for_timeout(150)
    page.click("#btnFilm")
    page.wait_for_function("window.__game.mode === 'film'")
    page.wait_for_timeout(500)
    snap("07-film-mode")

    browser.close()

assert not errors, f"Console/Page errors detected: {errors}"
print("ALL PLAYWRIGHT GAME CHECKS PASSED!", flush=True)
