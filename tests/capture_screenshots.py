"""Regenerate the README screenshots: 1440 px desktop and 390 px mobile.

Run from the repository root:
    python tests/capture_screenshots.py

Both shots are taken with the demo signal playing so the array is animated.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from PIL import Image  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

from _site import Site, launch_browser  # noqa: E402

OUT = Path(__file__).resolve().parent / "screenshots"
SHOTS = (
    ("desktop-1440", 1440, 900),
    ("mobile-390", 390, 844),
)


def main() -> int:
    OUT.mkdir(exist_ok=True)
    with Site() as site, sync_playwright() as playwright:
        browser = launch_browser(playwright)
        try:
            for name, width, height in SHOTS:
                page = browser.new_page(
                    viewport={"width": width, "height": height},
                    device_scale_factor=1,
                )
                page.goto(site.index_url, wait_until="networkidle")
                page.click("#play")
                page.wait_for_timeout(2600)
                target = OUT / f"{name}.png"
                page.screenshot(path=str(target), full_page=True)
                page.close()
                with Image.open(target) as image:
                    actual_width, actual_height = image.size
                if actual_width != width:
                    print(f"FAIL  {target.name}: expected width {width}px, got {actual_width}px")
                    return 1
                print(
                    f"wrote {target.relative_to(OUT.parent.parent)} "
                    f"({actual_width}x{actual_height}, PNG)"
                )
        finally:
            browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
