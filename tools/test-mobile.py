"""End-to-end Playwright WebGL verification for Khnorng Phsar Mobile Physics, Walking, Jumping, Hover-Stop & Flight."""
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

    def push_joystick(x0=95, y0=670, x1=110, y1=620, pid=11):
        return page.evaluate(
            """([x0, y0, x1, y1, pid]) => {
              const view = document.getElementById('view');
              const emit = (type, x, y, buttons) => {
                view.dispatchEvent(new PointerEvent(type, {
                  bubbles: true,
                  cancelable: true,
                  pointerId: pid,
                  pointerType: 'touch',
                  isPrimary: true,
                  clientX: x,
                  clientY: y,
                  button: 0,
                  buttons,
                }));
              };
              emit('pointerdown', x0, y0, 1);
              emit('pointermove', (x0 + x1) * 0.5, (y0 + y1) * 0.5, 1);
              emit('pointermove', x1, y1, 1);
              return {
                joy: window.__mobileGame.joy,
                inp: window.__mobileGame.readInput(),
              };
            }""",
            [x0, y0, x1, y1, pid],
        )

    def release_joystick(x1=110, y1=620, pid=11):
        return page.evaluate(
            """([x1, y1, pid]) => {
              const view = document.getElementById('view');
              view.dispatchEvent(new PointerEvent('pointerup', {
                bubbles: true,
                cancelable: true,
                pointerId: pid,
                pointerType: 'touch',
                isPrimary: true,
                clientX: x1,
                clientY: y1,
                button: 0,
                buttons: 0,
              }));
              return window.__mobileGame.joy;
            }""",
            [x1, y1, pid],
        )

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

    # 2. Tap #btnExplore -> starts GROUNDED & STOPPED on Start Rock with JUMP button
    page.locator("#btnExplore").tap()
    page.wait_for_function("window.__mobileGame && window.__mobileGame.ready && window.__mobileGame.mode === 'explore'")
    page.evaluate("window.__mobileGame.stepTest(0.6, { moveX: 0, moveZ: 0 }, true)")
    page.wait_for_timeout(100)

    init_state = page.evaluate("""() => {
      const g = window.__mobileGame;
      const f = g.flight;
      const altEl = document.getElementById('altControls');
      return {
        mode: g.mode,
        ringsTotal: g.rings.total,
        canvasSize: g.canvasSize,
        scrollWidth: document.documentElement.scrollWidth,
        hudVisible: !document.getElementById('gameHud').hidden,
        locomotion: f.locomotion,
        grounded: f.grounded,
        speed: f.speed,
        stateLabel: f.stateLabel,
        spinText: document.getElementById('btnSpin').textContent.trim().toUpperCase(),
        flightBtnText: (document.getElementById('btnFlightMode')?.textContent || '').trim().toUpperCase(),
        altHidden: !altEl || altEl.hidden || getComputedStyle(altEl).display === 'none',
      };
    }""")
    assert init_state["ringsTotal"] == 40, f"Expected 40 open-world rings, got {init_state}"
    expected_portrait_aspect = 390 / 844
    portrait_aspect = init_state["canvasSize"]["aspect"]
    assert abs(portrait_aspect - expected_portrait_aspect) < 0.08, (
        f"Portrait canvas aspect mismatch (vertical stretching?): got {portrait_aspect:.4f}, "
        f"expected ~{expected_portrait_aspect:.4f}, canvasSize={init_state['canvasSize']}"
    )
    assert init_state["scrollWidth"] <= 390, f"Horizontal overflow in portrait explore: {init_state}"
    assert init_state["hudVisible"], f"Expected #gameHud visible in explore mode: {init_state}"
    assert init_state["locomotion"] == "ground" and init_state["grounded"] is True, (
        f"Expected mobile Open World to start grounded: {init_state}"
    )
    assert init_state["speed"] < 0.05, f"Expected mobile Open World to start stopped (< 0.05), got {init_state}"
    assert init_state["stateLabel"] == "STANDING", f"Expected STANDING at start, got {init_state}"
    assert "JUMP" in init_state["spinText"], f"Expected #btnSpin to show JUMP on ground, got {init_state}"
    assert "FLY" in init_state["flightBtnText"], f"Expected #btnFlightMode to show FLY on ground, got {init_state}"
    assert init_state["altHidden"] is True, f"Expected #altControls hidden on ground, got {init_state}"

    # 3. Left-thumb joystick walk push (95, 670) -> (103, 634) below sprint threshold walks Hanuman across Start Rock meadow
    joy_walk = push_joystick(95, 670, 103, 634, pid=11)
    assert joy_walk["joy"]["active"] is True, f"Expected touch joystick active: {joy_walk}"

    walk_state = page.evaluate("""() => {
      const g = window.__mobileGame;
      g.stepTest(1.1, null, true);
      const f = g.flight;
      return {
        locomotion: f.locomotion,
        grounded: f.grounded,
        groundSpeed: f.groundSpeed,
        walkCycle: f.walkCycle,
        speed: f.speed,
        stateLabel: f.stateLabel,
      };
    }""")
    assert walk_state["locomotion"] == "ground" and walk_state["grounded"] is True, (
        f"Expected Hanuman grounded while walking: {walk_state}"
    )
    assert walk_state["stateLabel"] == "WALKING", f"Expected stateLabel === 'WALKING', got {walk_state}"
    assert walk_state["groundSpeed"] > 2.0, f"Expected groundSpeed > 2 while pushing joystick, got {walk_state}"
    assert walk_state["walkCycle"] > 1.0, f"Expected walkCycle > 1 while pushing joystick, got {walk_state}"
    snap("02-portrait-walk")

    # Release touch -> step 1.0s -> Hanuman stops cleanly
    joy_rel = release_joystick(103, 634, pid=11)
    assert joy_rel["active"] is False, f"Expected joystick inactive after pointerup: {joy_rel}"
    stop_state = page.evaluate("""() => {
      const g = window.__mobileGame;
      g.stepTest(1.0, null, false);
      const f = g.flight;
      return { locomotion: f.locomotion, grounded: f.grounded, speed: f.speed, stateLabel: f.stateLabel };
    }""")
    assert stop_state["speed"] < 0.15, f"Expected Hanuman to stop (< 0.15) after releasing joystick, got {stop_state}"
    assert stop_state["stateLabel"] == "STANDING", f"Expected STANDING after releasing joystick, got {stop_state}"

    # 4. Tap #btnSpin (JUMP!) -> grounded === false & gravity brings him cleanly back down
    page.locator("#btnSpin").tap()
    jump_state = page.evaluate("""() => {
      const g = window.__mobileGame;
      g.stepTest(0.06, null, false);
      return {
        locomotion: g.flight.locomotion,
        grounded: g.flight.grounded,
        velY: g.flight.vel.y,
        stateLabel: g.flight.stateLabel,
      };
    }""")
    assert jump_state["grounded"] is False and jump_state["velY"] > 5.0, (
        f"Expected physics jump on #btnSpin tap (grounded=false, velY>5), got {jump_state}"
    )

    land_state = page.evaluate("""() => {
      const g = window.__mobileGame;
      for (let i = 0; i < 24 && !g.flight.grounded; i++) {
        g.stepTest(0.1, null, false);
      }
      return { locomotion: g.flight.locomotion, grounded: g.flight.grounded, stateLabel: g.flight.stateLabel };
    }""")
    assert land_state["grounded"] is True and land_state["locomotion"] == "ground", (
        f"Expected real gravity to land Hanuman back on terrain, got {land_state}"
    )

    # 5. Tap #btnFlightMode (FLY!) -> locomotion === 'air', #altControls visible, #btnSpin switches to SPIN
    page.locator("#btnFlightMode").tap()
    fly_ui = page.evaluate("""() => {
      const g = window.__mobileGame;
      g.stepTest(0.25, null, true);
      const vis = (id) => {
        const el = document.getElementById(id);
        if (!el || el.hidden) return false;
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden';
      };
      return {
        locomotion: g.flight.locomotion,
        grounded: g.flight.grounded,
        altVisible: vis('altControls'),
        climbUpVisible: vis('btnClimbUp'),
        climbDownVisible: vis('btnClimbDown'),
        spinText: document.getElementById('btnSpin').textContent.trim().toUpperCase(),
        flightBtnText: (document.getElementById('btnFlightMode')?.textContent || '').trim().toUpperCase(),
      };
    }""")
    assert fly_ui["locomotion"] == "air" and fly_ui["grounded"] is False, f"Expected air mode after #btnFlightMode tap: {fly_ui}"
    assert fly_ui["altVisible"] is True and fly_ui["climbUpVisible"] is True and fly_ui["climbDownVisible"] is True, (
        f"Expected #altControls, #btnClimbUp & #btnClimbDown visible in air mode: {fly_ui}"
    )
    assert "SPIN" in fly_ui["spinText"], f"Expected #btnSpin to switch to SPIN in air mode, got {fly_ui}"
    assert "LAND" in fly_ui["flightBtnText"], f"Expected #btnFlightMode to switch to LAND in air mode, got {fly_ui}"

    # 6. Briefly hold #btnClimbUp to gain clean altitude, then push joystick in air -> fly -> snap -> release -> mid-air hover-stop!
    climb_gain = page.evaluate("""() => {
      const g = window.__mobileGame;
      const btn = document.getElementById('btnClimbUp');
      const y0 = g.flight.world.y;
      btn.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', clientX: 0, clientY: 0, button: 0, buttons: 1,
      }));
      g.stepTest(0.65, null, false);
      btn.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', clientX: 0, clientY: 0, button: 0, buttons: 0,
      }));
      return g.flight.world.y - y0;
    }""")
    assert climb_gain > 2.5, f"Expected #btnClimbUp hold to ascend (> 2.5m), got {climb_gain:.2f}m"

    joy_air = push_joystick(95, 670, 110, 620, pid=12)
    assert joy_air["joy"]["active"] is True, f"Expected touch joystick active in air: {joy_air}"
    air_fly = page.evaluate("""() => {
      const g = window.__mobileGame;
      g.stepTest(1.5, null, true);
      const f = g.flight;
      return { locomotion: f.locomotion, speed: f.speed, stateLabel: f.stateLabel };
    }""")
    assert air_fly["locomotion"] == "air" and air_fly["speed"] > 5.0, (
        f"Expected forward flight in air via joystick, got {air_fly}"
    )
    snap("03-portrait-fly")

    release_joystick(110, 620, pid=12)
    hover_state = page.evaluate("""() => {
      const g = window.__mobileGame;
      g.stepTest(2.0, null, false);
      const f = g.flight;
      return { locomotion: f.locomotion, speed: f.speed, stateLabel: f.stateLabel };
    }""")
    assert hover_state["locomotion"] == "air", f"Expected still in air mode during hover-stop: {hover_state}"
    assert hover_state["speed"] < 0.25, f"Expected mid-air hover-stop speed < 0.25, got {hover_state}"
    assert hover_state["stateLabel"] == "HOVERING", f"Expected HOVERING after releasing joystick in air, got {hover_state}"

    # 7. Open #warpSheet -> snap -> warp to High Clouds -> snap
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
    page.evaluate("window.__mobileGame.stepTest(0.8, { moveX: 0, moveZ: 0, climb: 0 }, true)")
    page.wait_for_timeout(120)
    snap("05-portrait-clouds")

    # ------------------------------------------------------------------
    # LANDSCAPE (844x390) — dynamic orientation resize, zero HUD overlap & Ridge Gate Run
    # ------------------------------------------------------------------

    # 8. Resize to Landscape 844x390, verify dynamic aspect resize + #btnOrbit + zero HUD overlap
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_timeout(350)
    page.evaluate("window.__mobileGame.stepTest(0.6, { moveX: 0.08, moveZ: 0, climb: 0 }, true)")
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

    page.locator("#btnOrbit").tap()
    assert page.evaluate("window.__mobileGame.orbitEnabled") is True, "Expected orbitEnabled === true after tapping #btnOrbit"

    overlap_check = page.evaluate("""() => {
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el || el.hidden) return null;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return null;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      };
      const intersects = (a, b) => a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const topBar = rect('#gameHud .hud-top');
      const topPill = rect('#gameHud .hud-pill');
      const topTools = rect('#gameHud .hud-tools');
      const cluster = rect('#actionCluster');
      const pills = rect('#actionPills');
      const mainCol = rect('#actionCluster .action-main-col');
      const alt = rect('#altControls');
      const joy = rect('#joyBase');
      const issues = [];
      if (intersects(topPill, topTools)) issues.push('hud-pill overlaps hud-tools');
      if (intersects(topBar, cluster)) issues.push('hud-top overlaps actionCluster');
      if (intersects(topBar, alt)) issues.push('hud-top overlaps altControls');
      if (intersects(topBar, joy)) issues.push('hud-top overlaps joyBase');
      if (intersects(joy, cluster)) issues.push('joyBase overlaps actionCluster');
      if (intersects(pills, mainCol)) issues.push('actionPills overlaps action-main-col');
      if (intersects(pills, alt)) issues.push('actionPills overlaps altControls');
      if (intersects(alt, mainCol)) issues.push('altControls overlaps action-main-col');
      for (const [name, r] of [['topPill', topPill], ['topTools', topTools], ['cluster', cluster], ['alt', alt], ['joy', joy]]) {
        if (r && (r.left < -1 || r.top < -1 || r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1)) {
          issues.push(`${name} clipped outside viewport: ${JSON.stringify(r)}`);
        }
      }
      return { issues, rects: { topBar, topPill, topTools, cluster, pills, mainCol, alt, joy } };
    }""")
    assert not overlap_check["issues"], f"Landscape HUD overlap/clipping detected: {overlap_check}"

    page.evaluate("window.__mobileGame.stepTest(0.8, { moveX: 0.15, moveZ: 0, climb: 0 }, true)")
    page.wait_for_timeout(120)
    snap("06-landscape-explore")

    # 9. Ridge Gate Run 22/22 on mobile -> seamless transition to Open World with non-blocking summit banner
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
      g.stepTest(1.0, { moveX: 0.2, moveZ: 1, y: 0.12 }, true);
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
print("ALL MOBILE PHYSICS, WALKING, JUMPING, HOVER-STOP & LANDSCAPE CHECKS PASSED!", flush=True)
