"""End-to-end Playwright WebGL verification for Khnorng Phsar Mobile Game (Portrait 390x844 & Landscape 844x390)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

root = Path(__file__).resolve().parent.parent
html_path = (root / (sys.argv[1] if len(sys.argv) > 1 else "mobile.html")).resolve()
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
    context = browser.new_context(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        is_mobile=True,
        device_scale_factor=2,
    )
    page = context.new_page()
    page.on("pageerror", on_err)
    page.on("console", lambda m: on_err(m.text[:600]) if m.type == "error" else None)
    page.set_default_timeout(90000)

    def snap(name):
        p = out_dir / f"mobile-{name}.jpg"
        page.screenshot(path=p, quality=90)
        print("SNAP:", p.name, flush=True)

    # ------------------------------------------------------------------
    # PORTRAIT (390x844, touch mobile, DPR=2)
    # ------------------------------------------------------------------

    # 1. Open mobile.html, wait for fonts, check zero horizontal overflow
    page.goto(html_path.as_uri())
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(300)

    title_state = page.evaluate("""() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      titleVisible: !document.getElementById('titleCard').hidden,
      btnExploreVisible: !document.getElementById('btnExplore').hidden,
    })""")
    assert title_state["scrollWidth"] <= 390, f"Horizontal scroll overflow on portrait title: {title_state}"
    assert title_state["titleVisible"] and title_state["btnExploreVisible"], f"Title screen not visible: {title_state}"
    snap("01-portrait-title")

    # 2. Tap #btnExplore, wait for engine ready & explore mode, step 3.8s
    page.locator("#btnExplore").tap()
    page.wait_for_function("window.__mobileGame && window.__mobileGame.ready && window.__mobileGame.mode === 'explore'")
    page.evaluate("window.__mobileGame.stepTest(3.8, { x: 0.1, y: 0.05 }, true)")
    page.wait_for_timeout(120)

    # 3. Verify 40 open-world rings & portrait canvas aspect ratio (zero vertical stretching)
    explore_state = page.evaluate("""() => ({
      mode: window.__mobileGame.mode,
      ringsTotal: window.__mobileGame.rings.total,
      canvasSize: window.__mobileGame.canvasSize,
      scrollWidth: document.documentElement.scrollWidth,
      hudVisible: !document.getElementById('gameHud').hidden,
    })""")
    assert explore_state["ringsTotal"] == 40, f"Expected 40 open-world rings, got {explore_state}"
    expected_portrait_aspect = 390 / 844
    portrait_aspect = explore_state["canvasSize"]["aspect"]
    assert abs(portrait_aspect - expected_portrait_aspect) < 0.08, (
        f"Portrait canvas aspect mismatch (vertical stretching?): got {portrait_aspect:.4f}, "
        f"expected ~{expected_portrait_aspect:.4f}, canvasSize={explore_state['canvasSize']}"
    )
    assert explore_state["scrollWidth"] <= 390, f"Horizontal overflow in portrait explore: {explore_state}"
    assert explore_state["hudVisible"], f"Expected #gameHud visible in explore mode: {explore_state}"
    snap("02-portrait-explore")

    # 4. Simulate left-thumb touch joystick drag via PointerEvent on #view
    before_joy = page.evaluate("({ az: window.__mobileGame.flight.azimuth, pitch: window.__mobileGame.flight.pitch })")
    joy_check = page.evaluate("""() => {
      const view = document.getElementById('view');
      const emit = (type, x, y, buttons) => {
        view.dispatchEvent(new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 11,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
          button: 0,
          buttons,
        }));
      };
      emit('pointerdown', 95, 670, 1);
      emit('pointermove', 115, 652, 1);
      emit('pointermove', 135, 635, 1);
      return {
        joy: window.__mobileGame.joy,
        inp: window.__mobileGame.readInput(),
      };
    }""")
    assert joy_check["joy"]["active"] is True, f"Expected touch joystick active: {joy_check}"
    assert joy_check["inp"]["x"] > 0.2 and joy_check["inp"]["y"] > 0.2, (
        f"Expected positive right/climb joystick input > 0.2, got {joy_check}"
    )

    page.evaluate("window.__mobileGame.stepTest(0.8, null, true)")
    page.wait_for_timeout(100)
    after_joy = page.evaluate("({ az: window.__mobileGame.flight.azimuth, pitch: window.__mobileGame.flight.pitch })")
    assert after_joy["az"] > before_joy["az"] + 0.08, (
        f"Expected Hanuman to turn right via touch joystick: before={before_joy}, after={after_joy}"
    )
    assert after_joy["pitch"] > before_joy["pitch"] + 0.03, (
        f"Expected Hanuman to climb via touch joystick: before={before_joy}, after={after_joy}"
    )
    snap("03-portrait-joystick")

    # Release touch joystick
    joy_released = page.evaluate("""() => {
      const view = document.getElementById('view');
      view.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        pointerId: 11,
        pointerType: 'touch',
        isPrimary: true,
        clientX: 135,
        clientY: 635,
        button: 0,
        buttons: 0,
      }));
      return window.__mobileGame.joy;
    }""")
    assert joy_released["active"] is False, f"Expected joystick inactive after pointerup: {joy_released}"

    # 5. Tap #btnSpin, open Warp bottom sheet (#btnMap), warp to High Clouds
    page.locator("#btnSpin").tap()
    recharge_after_spin = page.evaluate("window.__mobileGame.flight.recharge")
    assert recharge_after_spin < 1.0, f"Expected spin boost to consume recharge (< 1), got {recharge_after_spin}"

    page.locator("#btnMap").tap()
    page.wait_for_timeout(280)
    sheet_visible = page.evaluate("""() => {
      const s = document.getElementById('warpSheet');
      if (!s || s.hidden) return false;
      const cs = getComputedStyle(s);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.1;
    }""")
    assert sheet_visible, "Expected #warpSheet to be visible after tapping #btnMap"
    snap("04-portrait-warp-sheet")

    clouds_btn = page.locator('#warpSheet button[data-warp="clouds"], [data-warp="clouds"]').first
    if clouds_btn.count() > 0 and clouds_btn.is_visible():
        clouds_btn.tap()
    else:
        page.evaluate("() => { window.__mobileGame.warp('clouds'); window.__mobileGame.closeWarpSheet(); }")
    page.wait_for_timeout(160)
    page.evaluate("window.__mobileGame.stepTest(1.0, { x: 0.12, y: 0.02 }, true)")
    page.wait_for_timeout(120)
    snap("05-portrait-clouds")

    # ------------------------------------------------------------------
    # LANDSCAPE (844x390) — dynamic orientation resize & Ridge Gate Run
    # ------------------------------------------------------------------

    # 6. Rotate viewport to Landscape 844x390, verify dynamic aspect resize + Glide/Orbit toggles
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_timeout(350)
    page.evaluate("window.__mobileGame.stepTest(0.8, { x: 0.08, y: 0.0 }, true)")
    page.wait_for_timeout(100)

    land_state = page.evaluate("""() => ({
      canvasSize: window.__mobileGame.canvasSize,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    })""")
    expected_land_aspect = 844 / 390
    land_aspect = land_state["canvasSize"]["aspect"]
    assert abs(land_aspect - expected_land_aspect) < 0.12, (
        f"Landscape canvas aspect mismatch after orientation resize: got {land_aspect:.4f}, "
        f"expected ~{expected_land_aspect:.4f}, canvasSize={land_state['canvasSize']}"
    )
    assert land_state["scrollWidth"] <= 844, f"Horizontal overflow in landscape explore: {land_state}"

    page.locator("#btnGlide").tap()
    page.locator("#btnOrbit").tap()
    toggles = page.evaluate("""() => ({
      slowGlide: window.__mobileGame.slowGlide,
      orbitEnabled: window.__mobileGame.orbitEnabled,
    })""")
    assert toggles["slowGlide"] is True, f"Expected slowGlide === true after tapping #btnGlide, got {toggles}"
    assert toggles["orbitEnabled"] is True, f"Expected orbitEnabled === true after tapping #btnOrbit, got {toggles}"

    page.evaluate("window.__mobileGame.stepTest(1.0, { x: 0.2, y: 0.0, slow: true }, true)")
    page.wait_for_timeout(120)
    snap("06-landscape-explore")

    # 7. Ridge Gate Run 22/22 on mobile -> seamless transition to Open World with non-blocking summit banner
    page.evaluate("window.__mobileGame.startGate()")
    page.wait_for_function("window.__mobileGame.mode === 'gate'")
    page.evaluate("""() => {
      const g = window.__mobileGame;
      for (let k = 0; k < 500 && g.mode === 'gate'; k++) {
        const nxt = g.flight.next;
        const inp = nxt ? { targetX: nxt.x, targetY: nxt.y } : { targetX: 0, targetY: 0 };
        if (nxt && g.flight.flying && g.flight.recharge >= 1 && nxt.t - g.flight.t < 0.3) g.spin();
        g.stepTest(0.1, inp, false);
      }
      g.stepTest(1.0, { x: 0.2, y: 0.12 }, true);
    }""")
    page.wait_for_timeout(150)

    summit_state = page.evaluate("""() => ({
      mode: window.__mobileGame.mode,
      bannerHidden: document.getElementById('courseBanner').hidden,
      flightComplete: window.__mobileGame.flight.complete,
    })""")
    assert summit_state["mode"] == "explore", f"Must seamlessly transition to open-world explore: {summit_state}"
    assert summit_state["bannerHidden"] is False, f"Non-blocking #courseBanner should show at summit: {summit_state}"
    assert summit_state["flightComplete"] is False, f"Flight must NEVER end/lock at summit: {summit_state}"
    snap("07-landscape-summit")

    context.close()
    browser.close()

assert not errors, f"Console/Page errors detected: {errors}"
print("ALL MOBILE PORTRAIT & LANDSCAPE CHECKS PASSED!", flush=True)
