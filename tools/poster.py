"""Export text-only treatments of the cover over the opening shot."""

from playwright.sync_api import sync_playwright
from pathlib import Path

base = Path("dist")
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"]
    )
    p = browser.new_page(
        viewport={"width": 1920, "height": 1080}, device_scale_factor=1
    )
    p.goto((base / "Hanuman.html").resolve().as_uri())
    p.add_style_tag(content="""
 .choices,#status{display:none}
 .type{margin-left:4.3%;transform:translateY(-1.57cqw)}
 .place{font-size:.94cqw}
 h1{font-size:8.17cqw}
 .latin{font-size:2.49cqw;margin-top:.64cqw}
 @media(max-aspect-ratio:4/5){
  .poster{background-position:center,59.6% 0}
  .type{margin-left:0;transform:none;margin-bottom:9.7dvh}
  .place{font-size:2.59cqw}
  h1{font-size:18.3cqw}
  .latin{font-size:6.35cqw}
 }""")
    p.evaluate("document.fonts.ready")
    p.screenshot(path=base / "Hanuman-Poster.jpg", quality=97)
    p.set_viewport_size({"width": 1080, "height": 1920})
    p.evaluate("document.fonts.ready")
    p.screenshot(path=base / "Hanuman-Poster-Vertical.jpg", quality=97)
    browser.close()
