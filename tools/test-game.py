"""End-to-end Playwright verification for endless Open-World Khnorng Phsar exploration & hover mouse-aim controls."""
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
        p = out_dir / f"explore-{name}.jpg"
        page.screenshot(path=p, quality=90)
        print("SNAP:", p.name, flush=True)

    # 1. Title screen (Play & Explore primary)
    snap("01-title")

    # 2. Launch primary Play & Explore open-world mode
    page.select_option("#qualitySelect", "0")
    page.click("#btnExplore")
    page.wait_for_function("window.__game && window.__game.ready && window.__game.mode === 'explore'")
    page.evaluate("window.__game.stepTest(4.2, { x: 0.15, y: 0.05 }, true)")
    page.wait_for_timeout(120)
    total_rings = page.evaluate("window.__game.rings.total")
    assert total_rings == 40, f"Expected 40 open-world sky rings, got {total_rings}"
    snap("02-open-world-ridge")

    # 2b. Dedicated Hover Mouse-Aim, Deadzone, KeyG Toggle, WASD Priority, Right-Drag Orbit & Scroll checks
    before_aim = page.evaluate("({ az: window.__game.flight.azimuth, pitch: window.__game.flight.pitch })")
    page.mouse.move(940, 250)
    page.evaluate("window.__game.stepTest(0.5, null, true)")
    page.wait_for_timeout(80)
    aim_state = page.evaluate("""() => {
      const g = window.__game;
      const guide = document.getElementById('aimGuide');
      const dot = document.getElementById('aimDot');
      const line = document.getElementById('aimSvgLine');
      return {
        mouseSteer: g.mouseSteer,
        aimActive: g.aimActive,
        btnMouse: document.getElementById('btnMouse').textContent.trim(),
        guideHidden: guide.hidden,
        dotLeft: dot.style.left,
        dotTop: dot.style.top,
        lineX2: Number(line.getAttribute('x2')),
        lineY2: Number(line.getAttribute('y2')),
        inp: g.readInput(),
        az: g.flight.azimuth,
        pitch: g.flight.pitch,
      };
    }""")
    assert aim_state["mouseSteer"] is True and aim_state["btnMouse"] == "Mouse: On", f"Expected Mouse: On by default, got {aim_state}"
    assert aim_state["aimActive"] is True and aim_state["guideHidden"] is False, f"Expected #aimGuide visible on hover, got {aim_state}"
    dot_x = float(aim_state["dotLeft"].rstrip("%"))
    dot_y = float(aim_state["dotTop"].rstrip("%"))
    assert dot_x > 65.0 and dot_y < 42.0, f"Expected #aimDot off-center near (73%, 35%), got ({dot_x}%, {dot_y}%)"
    assert aim_state["lineX2"] > 65.0 and aim_state["lineY2"] < 42.0, f"Expected #aimSvgLine tethered off-center, got ({aim_state['lineX2']}, {aim_state['lineY2']})"
    assert aim_state["inp"]["x"] > 0.15 and aim_state["inp"]["y"] > 0.05, f"Expected smooth positive hover steering, got {aim_state['inp']}"
    assert aim_state["az"] > before_aim["az"] + 0.05, f"Expected flight azimuth to steer right: before={before_aim['az']}, after={aim_state['az']}"
    assert aim_state["pitch"] > before_aim["pitch"] + 0.01, f"Expected flight pitch to climb smoothly: before={before_aim['pitch']}, after={aim_state['pitch']}"
    snap("02-mouse-aim")

    # Center deadzone yields zero steering
    page.mouse.move(640, 360)
    dz_inp = page.evaluate("window.__game.readInput()")
    assert abs(dz_inp["x"]) < 1e-6 and abs(dz_inp["y"]) < 1e-6, f"Expected zero steering inside center deadzone, got {dz_inp}"

    # Keyboard WASD takes clean priority over hover mouse steering
    page.mouse.move(940, 250)
    assert page.evaluate("window.__game.readInput().x > 0.05 && window.__game.aimActive"), "Hover aim should re-engage on mouse move"
    page.keyboard.down("KeyA")
    kb_state = page.evaluate("""() => ({
      inp: window.__game.readInput(),
      guideHidden: document.getElementById('aimGuide').hidden,
      aimActive: window.__game.aimActive,
    })""")
    assert kb_state["inp"]["x"] == -1 and kb_state["guideHidden"] and not kb_state["aimActive"], f"Keyboard must take priority over hover aim: {kb_state}"
    page.keyboard.up("KeyA")

    # KeyG toggles Mouse: Off (hides #aimGuide & zeroes steering) and restores Mouse: On
    page.mouse.move(940, 250)
    assert page.evaluate("!document.getElementById('aimGuide').hidden"), "Expected #aimGuide visible before KeyG off"
    page.keyboard.press("KeyG")
    off_state = page.evaluate("""() => ({
      mouseSteer: window.__game.mouseSteer,
      btnMouse: document.getElementById('btnMouse').textContent.trim(),
      guideHidden: document.getElementById('aimGuide').hidden,
      inp: window.__game.readInput(),
    })""")
    assert off_state["mouseSteer"] is False and off_state["btnMouse"] == "Mouse: Off" and off_state["guideHidden"], f"KeyG should disable mouse steering: {off_state}"
    assert off_state["inp"]["x"] == 0 and off_state["inp"]["y"] == 0, f"Expected zero input when Mouse: Off, got {off_state['inp']}"
    page.mouse.move(960, 240)
    assert page.evaluate("document.getElementById('aimGuide').hidden && window.__game.readInput().x === 0"), "Mouse move while Mouse: Off must keep #aimGuide hidden"
    page.keyboard.press("KeyG")
    on_state = page.evaluate("""() => ({
      mouseSteer: window.__game.mouseSteer,
      btnMouse: document.getElementById('btnMouse').textContent.trim(),
      guideHidden: document.getElementById('aimGuide').hidden,
    })""")
    assert on_state["mouseSteer"] is True and on_state["btnMouse"] == "Mouse: On" and not on_state["guideHidden"], f"Second KeyG should restore Mouse: On: {on_state}"

    # Right-click drag activates temporary 360° orbit without opening context menu or throwing errors
    page.evaluate("""() => {
      window.__ctxBlocked = null;
      window.addEventListener('contextmenu', (e) => { window.__ctxBlocked = e.defaultPrevented; });
    }""")
    page.mouse.move(640, 360)
    page.mouse.down(button="right")
    assert page.evaluate("window.__game.rightOrbit && document.getElementById('aimGuide').hidden"), "Right-click should engage temporary orbit and hide #aimGuide"
    page.mouse.move(780, 300, steps=6)
    page.evaluate("window.__game.stepTest(0.12, null, false)")
    page.mouse.up(button="right")
    assert page.evaluate("!window.__game.rightOrbit"), "Releasing right-click should return smoothly to chase camera"
    assert page.evaluate("window.__ctxBlocked !== false"), "Right-click context menu was not prevented!"

    # Scroll wheel shifts between Slow Glide and Cruise in Explore mode
    page.mouse.move(640, 360)
    page.mouse.wheel(0, 120)
    assert page.evaluate("window.__game.slowGlide && document.getElementById('btnSlow').textContent.trim() === 'Slow Glide'"), "Scroll down should enable Slow Glide"
    page.wait_for_timeout(310)
    page.mouse.wheel(0, -120)
    assert page.evaluate("!window.__game.slowGlide && document.getElementById('btnSlow').textContent.trim() === 'Cruise'"), "Scroll up should return to Cruise"

    # Hovering HUD button leaves #view, hiding #aimGuide cleanly for remaining scenic checks
    page.locator("#btnMouse").hover()
    assert page.evaluate("document.getElementById('aimGuide').hidden && window.__game.readInput().x === 0 && window.__game.readInput().y === 0"), "Hovering HUD must leave canvas and zero hover steering"

    # 3. Warp to High Clouds & toggle 360° Orbit Camera + Slow Glide
    page.evaluate("""() => {
      window.__game.warp('clouds');
      document.getElementById('btnSlow').click();
      window.__game.toggleOrbit();
      window.__game.stepTest(1.5, { x: 0.25, y: 0.0, slow: true }, true);
    }""")
    page.wait_for_timeout(120)
    snap("03-high-clouds-orbit")

    # 4. Warp to Valley Pass to verify low-altitude environment exploration
    page.evaluate("""() => {
      window.__game.toggleOrbit();
      window.__game.warp('valley');
      window.__game.stepTest(1.2, { x: -0.2, y: -0.1 }, true);
    }""")
    page.wait_for_timeout(120)
    snap("04-valley-pass")

    # 5. Start Ridge Gate Run, complete all 22 gates, and confirm seamless transition into Open World (NO blocking end game!)
    page.evaluate("window.__game.startGate()")
    page.wait_for_function("window.__game.mode === 'gate'")
    page.evaluate("""() => {
      const g = window.__game;
      for (let k = 0; k < 500 && g.mode === 'gate'; k++) {
        const nxt = g.flight.next;
        const inp = nxt ? { targetX: nxt.x, targetY: nxt.y } : { targetX: 0, targetY: 0 };
        if (nxt && g.flight.flying && g.flight.recharge >= 1 && nxt.t - g.flight.t < 0.3) g.spin();
        g.stepTest(0.1, inp, false);
      }
      g.stepTest(1.2, { x: 0.25, y: 0.15 }, true);
    }""")
    page.wait_for_timeout(150)
    assert page.evaluate("window.__game.mode === 'explore'"), "Must seamlessly transition to open-world exploration!"
    assert page.evaluate("!document.getElementById('courseBanner').hidden"), "Non-blocking summit banner should show!"
    assert page.evaluate("!window.__game.flight.complete"), "Flight must NEVER end/lock!"
    snap("05-summit-continues-exploring")

    browser.close()

assert not errors, f"Console/Page errors detected: {errors}"
print("ALL ENDLESS OPEN-WORLD & MOUSE-AIM CHECKS PASSED!", flush=True)
