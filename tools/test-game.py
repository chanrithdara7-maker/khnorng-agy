"""End-to-end Playwright verification for Khnorng Phsar Open-World Physics, Walking, Jumping, Hover-Stop & Flight."""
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

    # 2. Launch primary Play & Explore open-world mode -> starts GROUNDED & STOPPED on Start Rock
    page.select_option("#qualitySelect", "0")
    page.click("#btnExplore")
    page.wait_for_function("window.__game && window.__game.ready && window.__game.mode === 'explore'")

    init_state = page.evaluate("""() => {
      const g = window.__game;
      const f = g.flight;
      return {
        ringsTotal: g.rings.total,
        locomotion: f.locomotion,
        grounded: f.grounded,
        speed: f.speed,
        stateLabel: f.stateLabel,
        autoCruise: g.autoCruise,
        btnFlightText: document.getElementById('btnFlightMode')?.textContent?.trim() || '',
        btnSlowText: document.getElementById('btnSlow')?.textContent?.trim() || '',
        guideHidden: document.getElementById('aimGuide').hidden,
      };
    }""")
    assert init_state["ringsTotal"] == 40, f"Expected 40 open-world sky rings, got {init_state}"
    assert init_state["locomotion"] == "ground", f"Expected Open World to start grounded, got {init_state}"
    assert init_state["grounded"] is True, f"Expected grounded === true at start, got {init_state}"
    assert init_state["speed"] < 0.05, f"Expected speed < 0.05 when idle at start, got {init_state}"
    assert init_state["stateLabel"] == "STANDING", f"Expected stateLabel === 'STANDING' at start, got {init_state}"
    assert init_state["autoCruise"] is False, f"Expected autoCruise === false by default, got {init_state}"
    assert init_state["btnFlightText"] == "Fly", f"Expected #btnFlightMode === 'Fly' on ground, got {init_state}"
    assert init_state["btnSlowText"] == "Auto-Fly: Off", f"Expected #btnSlow === 'Auto-Fly: Off' by default, got {init_state}"
    assert init_state["guideHidden"] is True, f"Expected #aimGuide hidden on ground, got {init_state}"

    # Moving mouse while grounded must NOT move Hanuman or show #aimGuide; stays stopped after 1.0s zero input
    page.mouse.move(940, 250)
    idle_state = page.evaluate("""() => {
      const g = window.__game;
      g.stepTest(1.0, { moveX: 0, moveZ: 0 }, true);
      const f = g.flight;
      return {
        locomotion: f.locomotion,
        grounded: f.grounded,
        speed: f.speed,
        stateLabel: f.stateLabel,
        guideHidden: document.getElementById('aimGuide').hidden,
        inp: g.readInput(),
      };
    }""")
    assert idle_state["locomotion"] == "ground" and idle_state["grounded"] is True, f"Expected grounded while idle: {idle_state}"
    assert idle_state["speed"] < 0.05, f"Expected speed < 0.05 after 1.0s zero input, got {idle_state}"
    assert idle_state["stateLabel"] == "STANDING", f"Expected STANDING after 1.0s zero input, got {idle_state}"
    assert idle_state["guideHidden"] is True and abs(idle_state["inp"]["moveZ"]) < 1e-6, (
        f"Mouse hover on ground must keep #aimGuide hidden and moveZ === 0: {idle_state}"
    )

    # 3. Walk forward along Start Rock / sunlit hilltop meadow and capture standing/walking preview
    page.keyboard.down("KeyW")
    walk_state = page.evaluate("""() => {
      const g = window.__game;
      g.stepTest(1.1, { moveZ: 1 }, true);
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
    assert walk_state["locomotion"] == "ground" and walk_state["grounded"] is True, f"Expected grounded while walking: {walk_state}"
    assert walk_state["stateLabel"] == "WALKING", f"Expected stateLabel === 'WALKING' on hilltop meadow, got {walk_state}"
    assert walk_state["walkCycle"] > 1.5, f"Expected walkCycle > 1.5 while walking, got {walk_state}"
    assert walk_state["groundSpeed"] > 2.5, f"Expected groundSpeed > 2.5 while walking, got {walk_state}"
    snap("02-stand-walk")
    page.keyboard.up("KeyW")

    # 4. Release movement -> cleanly stops back to STANDING
    stop_state = page.evaluate("""() => {
      const g = window.__game;
      g.stepTest(1.2, { moveX: 0, moveZ: 0 }, false);
      const f = g.flight;
      return { locomotion: f.locomotion, grounded: f.grounded, speed: f.speed, stateLabel: f.stateLabel };
    }""")
    assert stop_state["speed"] < 0.1, f"Expected clean ground stop (speed < 0.1), got {stop_state}"
    assert stop_state["stateLabel"] == "STANDING", f"Expected STANDING after stopping, got {stop_state}"

    # 5. Physics Jump & Real Gravity Landing
    jump_state = page.evaluate("""() => {
      const g = window.__game;
      const ok = g.jump();
      g.stepTest(0.06, { moveX: 0, moveZ: 0 }, false);
      return {
        ok,
        locomotion: g.flight.locomotion,
        grounded: g.flight.grounded,
        velY: g.flight.vel.y,
        stateLabel: g.flight.stateLabel,
      };
    }""")
    assert jump_state["ok"] is True, f"Expected jump() to return true: {jump_state}"
    assert jump_state["grounded"] is False, f"Expected grounded === false after jump(): {jump_state}"
    assert jump_state["velY"] > 5.0, f"Expected vel.y > 5 after jump(), got {jump_state}"

    land_state = page.evaluate("""() => {
      const g = window.__game;
      for (let i = 0; i < 24 && !g.flight.grounded; i++) {
        g.stepTest(0.1, { moveX: 0, moveZ: 0 }, false);
      }
      return {
        locomotion: g.flight.locomotion,
        grounded: g.flight.grounded,
        velY: g.flight.vel.y,
        stateLabel: g.flight.stateLabel,
      };
    }""")
    assert land_state["grounded"] is True and land_state["locomotion"] == "ground", (
        f"Expected gravity landing back to grounded === true, got {land_state}"
    )

    # 6. Take off into flight (#btnFlightMode / takeOff()), fly forward & verify hover mouse-aim, KeyG, right-drag orbit
    page.click("#btnFlightMode")
    air_state = page.evaluate("""() => {
      const g = window.__game;
      g.stepTest(1.4, { moveZ: 1, y: 0.15, climb: 0.35 }, true);
      const f = g.flight;
      return {
        locomotion: f.locomotion,
        grounded: f.grounded,
        speed: f.speed,
        stateLabel: f.stateLabel,
        btnFlightText: document.getElementById('btnFlightMode')?.textContent?.trim() || '',
        az: f.azimuth,
        pitch: f.pitch,
      };
    }""")
    assert air_state["locomotion"] == "air" and air_state["grounded"] is False, f"Expected air mode after takeoff: {air_state}"
    assert air_state["btnFlightText"] == "Land", f"Expected #btnFlightMode === 'Land' in air, got {air_state}"
    assert air_state["speed"] > 5.0, f"Expected forward flight speed > 5, got {air_state}"

    # Hover mouse-aim while flying forward with KeyW held
    before_aim = page.evaluate("({ az: window.__game.flight.azimuth, pitch: window.__game.flight.pitch })")
    page.keyboard.down("KeyW")
    page.mouse.move(940, 250)
    aim_state = page.evaluate("""() => {
      const g = window.__game;
      g.stepTest(0.55, null, true);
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
    assert aim_state["aimActive"] is True and aim_state["guideHidden"] is False, f"Expected #aimGuide visible while flying, got {aim_state}"
    dot_x = float(aim_state["dotLeft"].rstrip("%"))
    dot_y = float(aim_state["dotTop"].rstrip("%"))
    assert dot_x > 65.0 and dot_y < 42.0, f"Expected #aimDot off-center near (73%, 35%), got ({dot_x}%, {dot_y}%)"
    assert aim_state["lineX2"] > 65.0 and aim_state["lineY2"] < 42.0, f"Expected #aimSvgLine off-center, got ({aim_state['lineX2']}, {aim_state['lineY2']})"
    assert aim_state["inp"]["x"] > 0.15 and aim_state["inp"]["y"] > 0.05, f"Expected smooth positive hover steering, got {aim_state['inp']}"
    assert aim_state["az"] > before_aim["az"] + 0.04, f"Expected flight azimuth to steer right: before={before_aim}, after={aim_state}"
    snap("03-flight-mouse-aim")

    # KeyG toggles Mouse: Off (hides #aimGuide) and restores Mouse: On
    page.keyboard.press("KeyG")
    off_state = page.evaluate("""() => ({
      mouseSteer: window.__game.mouseSteer,
      btnMouse: document.getElementById('btnMouse').textContent.trim(),
      guideHidden: document.getElementById('aimGuide').hidden,
    })""")
    assert off_state["mouseSteer"] is False and off_state["btnMouse"] == "Mouse: Off" and off_state["guideHidden"], (
        f"KeyG should disable mouse steering: {off_state}"
    )
    page.keyboard.press("KeyG")
    on_state = page.evaluate("""() => ({
      mouseSteer: window.__game.mouseSteer,
      btnMouse: document.getElementById('btnMouse').textContent.trim(),
      guideHidden: document.getElementById('aimGuide').hidden,
    })""")
    assert on_state["mouseSteer"] is True and on_state["btnMouse"] == "Mouse: On" and not on_state["guideHidden"], (
        f"Second KeyG should restore Mouse: On: {on_state}"
    )
    page.keyboard.up("KeyW")

    # Right-click drag activates temporary 360° orbit without opening context menu
    page.evaluate("""() => {
      window.__ctxBlocked = null;
      window.addEventListener('contextmenu', (e) => { window.__ctxBlocked = e.defaultPrevented; });
    }""")
    page.mouse.move(640, 360)
    page.mouse.down(button="right")
    assert page.evaluate("window.__game.rightOrbit && document.getElementById('aimGuide').hidden"), (
        "Right-click should engage temporary orbit and hide #aimGuide"
    )
    page.mouse.move(780, 300, steps=6)
    page.evaluate("window.__game.stepTest(0.12, null, false)")
    page.mouse.up(button="right")
    assert page.evaluate("!window.__game.rightOrbit"), "Releasing right-click should return smoothly to chase camera"
    assert page.evaluate("window.__ctxBlocked !== false"), "Right-click context menu was not prevented!"

    # 7. Mid-Air Hover-Stop: step 2.0s with zero input -> cleanly brakes to HOVERING (speed < 0.2),
    # and moving mouse off-center without KeyW (autoCruise off) keeps #aimGuide hidden and azimuth steady!
    hover_state = page.evaluate("""() => {
      const g = window.__game;
      g.stepTest(2.0, { moveX: 0, moveZ: 0, climb: 0 }, false);
      const f = g.flight;
      return {
        locomotion: f.locomotion,
        grounded: f.grounded,
        speed: f.speed,
        stateLabel: f.stateLabel,
        az: f.azimuth,
      };
    }""")
    assert hover_state["locomotion"] == "air", f"Expected still in air mode during hover-stop: {hover_state}"
    assert hover_state["speed"] < 0.2, f"Expected mid-air hover-stop speed < 0.2, got {hover_state}"
    assert hover_state["stateLabel"] == "HOVERING", f"Expected stateLabel === 'HOVERING', got {hover_state}"

    page.mouse.move(940, 250)
    hover_idle_mouse = page.evaluate("""() => {
      const g = window.__game;
      const azBefore = g.flight.azimuth;
      g.stepTest(0.6, null, false);
      return {
        azBefore,
        azAfter: g.flight.azimuth,
        speed: g.flight.speed,
        stateLabel: g.flight.stateLabel,
        guideHidden: document.getElementById('aimGuide').hidden,
        aimActive: g.aimActive,
        inp: g.readInput(),
      };
    }""")
    assert hover_idle_mouse["guideHidden"] is True and hover_idle_mouse["aimActive"] is False, (
        f"Off-center mouse during idle hover must keep #aimGuide hidden: {hover_idle_mouse}"
    )
    assert abs(hover_idle_mouse["azAfter"] - hover_idle_mouse["azBefore"]) < 0.02, (
        f"Off-center mouse during idle hover must keep azimuth steady: {hover_idle_mouse}"
    )
    assert hover_idle_mouse["speed"] < 0.2 and hover_idle_mouse["stateLabel"] == "HOVERING", (
        f"Idle hover must remain HOVERING at < 0.2 m/s: {hover_idle_mouse}"
    )
    page.locator("#btnMouse").hover()

    # 8. Warp to High Clouds + 360° Orbit Camera while hovering in mid-air
    page.evaluate("""() => {
      window.__game.warp('clouds');
      window.__game.toggleOrbit();
      window.__game.stepTest(0.8, { moveX: 0, moveZ: 0, climb: 0 }, true);
    }""")
    page.wait_for_timeout(120)
    clouds_state = page.evaluate("""() => ({
      locomotion: window.__game.flight.locomotion,
      speed: window.__game.flight.speed,
      stateLabel: window.__game.flight.stateLabel,
    })""")
    assert clouds_state["locomotion"] == "air" and clouds_state["speed"] < 0.2, (
        f"Expected calm mid-air hover at High Clouds, got {clouds_state}"
    )
    snap("04-hover-and-clouds")

    # 9. Ridge Gate Run 22/22 -> seamless transition into Open World (NO blocking end game!)
    page.evaluate("window.__game.toggleOrbit()")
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
      g.stepTest(1.2, { moveX: 0.2, moveZ: 1, y: 0.12 }, true);
    }""")
    page.wait_for_timeout(150)
    assert page.evaluate("window.__game.mode === 'explore'"), "Must seamlessly transition to open-world exploration!"
    assert page.evaluate("!document.getElementById('courseBanner').hidden"), "Non-blocking summit banner should show!"
    assert page.evaluate("!window.__game.flight.complete"), "Flight must NEVER end/lock!"
    snap("05-summit-continues-exploring")

    browser.close()

assert not errors, f"Console/Page errors detected: {errors}"
print("ALL DESKTOP PHYSICS, WALKING, JUMPING, HOVER-STOP & GATE RUN CHECKS PASSED!", flush=True)
