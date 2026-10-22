"""Headless smoke test for REACTOR.

Covers every main flow except the microphone, which needs a real device and a
permission prompt.

Run from the repository root:
    python tests/smoke_test.py

Exit code 0 means every check passed.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from playwright.sync_api import Page, sync_playwright  # noqa: E402

from _site import Site, launch_browser  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
WAV = ROOT / "tests" / "test-tone.wav"
STATE_JS = """() => ({
  mode, playing, angle, zoom, gain, smoothing, offset,
  status: document.getElementById('status').textContent,
  track: document.getElementById('trackname').textContent,
  duration: document.getElementById('duration').textContent,
  elapsed: document.getElementById('elapsed').textContent,
  level: document.getElementById('level').textContent,
  freq: document.getElementById('freq').textContent,
  seekDisabled: document.getElementById('seek').disabled
})"""

checks = 0
failures: list[str] = []


def check(label: str, condition: bool, detail: str = "") -> None:
    global checks
    checks += 1
    if condition:
        print(f"PASS  {label}")
    else:
        failures.append(f"{label} -- {detail}")
        print(f"FAIL  {label}  {detail}")


def has_digits(value: str) -> bool:
    return re.search(r"\d", value) is not None


def watch_errors(page: Page) -> tuple[list[str], list[str]]:
    script_errors: list[str] = []
    console_errors: list[str] = []
    page.on("pageerror", lambda exc: script_errors.append(str(exc)))
    page.on(
        "console",
        lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
    )
    return script_errors, console_errors


def main() -> int:
    check("test tone exists", WAV.is_file(), str(WAV))

    with Site() as site, sync_playwright() as playwright:
        browser = launch_browser(playwright)
        try:
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.set_default_timeout(8000)
            script_errors, console_errors = watch_errors(page)

            page.goto(site.index_url, wait_until="networkidle")
            page.wait_for_timeout(700)

            check(
                "page title",
                page.title() == "REACTOR — 声场反应堆",
                page.title(),
            )
            check(
                "rod count rendered",
                page.locator("#count").inner_text().strip() == "709",
                page.locator("#count").inner_text(),
            )
            check(
                "initial state is idle demo",
                "待机" in page.locator("#status").inner_text(),
                page.locator("#status").inner_text(),
            )

            # --- demo source: play, meters, pause -----------------------------
            page.click("#play")
            page.wait_for_function("() => playing === true")
            page.wait_for_function(
                "() => /\\d/.test(document.getElementById('level').textContent)",
                timeout=6000,
            )
            page.wait_for_function(
                "() => /\\d/.test(document.getElementById('freq').textContent)",
                timeout=6000,
            )
            page.wait_for_function(
                "() => document.getElementById('elapsed').textContent !== '00:00'",
                timeout=6000,
            )
            page.wait_for_timeout(400)
            state = page.evaluate(STATE_JS)
            check(
                "demo starts playing",
                state["playing"] and state["mode"] == "demo",
                str(state),
            )
            check(
                "demo status label",
                "运行中" in state["status"] and "演示信号" in state["status"],
                state["status"],
            )
            check("level meter has a number", has_digits(state["level"]), state["level"])
            check("frequency meter has a number", has_digits(state["freq"]), state["freq"])
            check(
                "demo elapsed time advances",
                state["elapsed"] != "00:00",
                state["elapsed"],
            )
            check(
                "demo timeline is disabled",
                state["seekDisabled"] is True,
                str(state["seekDisabled"]),
            )

            page.click("#play")
            page.wait_for_timeout(350)
            state = page.evaluate(STATE_JS)
            check("pause stops playback", state["playing"] is False, str(state))
            check("pause status label", "待机" in state["status"], state["status"])

            # --- fullscreen toggle -------------------------------------------
            page.click("#fullscreen")
            page.wait_for_timeout(800)
            entered = page.evaluate("() => document.fullscreenElement !== null")
            check("fullscreen enters", entered, "document.fullscreenElement is null")
            label = page.locator("#fullscreen").inner_text()
            check(
                "fullscreen button label toggles",
                ("退出全屏" in label) is entered,
                label,
            )
            if entered:
                page.click("#fullscreen")
                page.wait_for_timeout(800)
            check(
                "fullscreen exits",
                page.evaluate("() => document.fullscreenElement === null"),
                "document.fullscreenElement is still set",
            )

            # --- local file: import, decode, seek, switch source --------------
            page.set_input_files("#file", str(WAV))
            page.wait_for_function(
                "() => document.getElementById('trackname').textContent === 'test-tone.wav'",
                timeout=10000,
            )
            page.wait_for_function("() => playing === true", timeout=8000)
            page.wait_for_function(
                "() => document.getElementById('elapsed').textContent !== '00:00'",
                timeout=6000,
            )
            page.wait_for_timeout(400)
            state = page.evaluate(STATE_JS)
            check(
                "file import starts analysis",
                state["playing"] and state["mode"] == "file",
                str(state),
            )
            check("file name shown", state["track"] == "test-tone.wav", state["track"])
            check("file duration shown", state["duration"] == "00:04", state["duration"])
            check(
                "file timeline is enabled",
                state["seekDisabled"] is False,
                str(state["seekDisabled"]),
            )
            check(
                "file elapsed time advances",
                state["elapsed"] != "00:00",
                state["elapsed"],
            )

            page.eval_on_selector(
                "#seek",
                "el => { el.value = '75'; el.dispatchEvent(new Event('change')); }",
            )
            page.wait_for_timeout(450)
            state = page.evaluate(STATE_JS)
            check(
                "seeking to 75% lands at three seconds",
                abs(state["offset"] - 3.0) < 0.01 and state["elapsed"] == "00:03",
                f"offset={state['offset']} elapsed={state['elapsed']}",
            )
            check("seek keeps playing", state["playing"] is True, str(state["playing"]))

            page.click("#play")
            page.wait_for_timeout(250)
            page.click("#demo")
            page.wait_for_function("() => playing === true && mode === 'demo'")
            page.wait_for_timeout(500)
            state = page.evaluate(STATE_JS)
            check(
                "switching back to demo restarts",
                state["playing"] and state["track"] == "REACTOR / 内置信号",
                str(state),
            )
            check(
                "demo duration label restored",
                state["duration"] == "DEMO / LOOP",
                state["duration"],
            )
            page.click("#play")
            page.wait_for_timeout(250)

            # --- sliders ------------------------------------------------------
            page.eval_on_selector(
                "#gain",
                "el => { el.value = '2.6'; el.dispatchEvent(new Event('input', {bubbles: true})); }",
            )
            page.eval_on_selector(
                "#smooth",
                "el => { el.value = '20'; el.dispatchEvent(new Event('input', {bubbles: true})); }",
            )
            page.eval_on_selector(
                "#volume",
                "el => { el.value = '60'; el.dispatchEvent(new Event('input', {bubbles: true})); }",
            )
            page.wait_for_timeout(300)
            check(
                "sensitivity output updates",
                page.locator("#gainval").inner_text().strip() == "2.6×",
                page.locator("#gainval").inner_text(),
            )
            check(
                "smoothing output updates",
                page.locator("#smoothval").inner_text().strip() == "20%",
                page.locator("#smoothval").inner_text(),
            )
            check(
                "volume output updates",
                page.locator("#volumeval").inner_text().strip() == "60%",
                page.locator("#volumeval").inner_text(),
            )
            state = page.evaluate(STATE_JS)
            check(
                "sensitivity and smoothing reach app state",
                abs(state["gain"] - 2.6) < 0.001 and abs(state["smoothing"] - 0.2) < 0.001,
                f"gain={state['gain']} smoothing={state['smoothing']}",
            )

            # --- view interaction: drag, wheel, reset -------------------------
            box = page.locator("#core").bounding_box()
            check("core canvas has a layout box", box is not None, str(box))
            if box:
                cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
                page.mouse.move(cx, cy)
                page.mouse.down()
                page.mouse.move(cx + 90, cy + 30, steps=8)
                page.mouse.up()
                page.wait_for_timeout(250)
                state = page.evaluate(STATE_JS)
                check(
                    "dragging rotates the view",
                    abs(state["angle"] + 0.32) > 0.3,
                    f"angle={state['angle']}",
                )

                page.mouse.move(cx, cy)
                page.mouse.wheel(0, -300)
                page.wait_for_timeout(250)
                state = page.evaluate(STATE_JS)
                check("wheel zooms in", state["zoom"] > 1.05, f"zoom={state['zoom']}")

                page.click("#reset")
                page.wait_for_timeout(250)
                state = page.evaluate(STATE_JS)
                check(
                    "reset restores the default view",
                    abs(state["angle"] + 0.32) < 1e-6 and abs(state["zoom"] - 1) < 1e-6,
                    f"angle={state['angle']} zoom={state['zoom']}",
                )

            check(
                "desktop page has no script errors",
                not script_errors,
                "; ".join(script_errors),
            )
            check(
                "desktop page has no console errors",
                not console_errors,
                "; ".join(console_errors),
            )
            page.close()

            # --- responsive layout -------------------------------------------
            mobile = browser.new_page(viewport={"width": 390, "height": 844})
            mobile.set_default_timeout(8000)
            mobile_script_errors, mobile_console_errors = watch_errors(mobile)
            mobile.goto(site.index_url, wait_until="networkidle")
            mobile.wait_for_timeout(700)
            layout = mobile.evaluate(
                """() => {
                  const stage = document.querySelector('.stage').getBoundingClientRect();
                  const aside = document.querySelector('aside').getBoundingClientRect();
                  return {
                    scrollWidth: document.documentElement.scrollWidth,
                    innerWidth,
                    stageWidth: Math.round(stage.width),
                    stageBottom: Math.round(stage.bottom),
                    asideTop: Math.round(aside.top),
                    canvasWidth: Math.round(document.getElementById('core').getBoundingClientRect().width)
                  };
                }"""
            )
            check(
                "mobile has no horizontal overflow",
                layout["scrollWidth"] <= layout["innerWidth"],
                str(layout),
            )
            check(
                "mobile stage fills the viewport width",
                layout["stageWidth"] == layout["innerWidth"] == layout["canvasWidth"],
                str(layout),
            )
            check(
                "mobile panel stacks below the stage",
                layout["asideTop"] >= layout["stageBottom"] - 1,
                str(layout),
            )
            check(
                "mobile page has no script errors",
                not mobile_script_errors,
                "; ".join(mobile_script_errors),
            )
            check(
                "mobile page has no console errors",
                not mobile_console_errors,
                "; ".join(mobile_console_errors),
            )
            mobile.close()
        finally:
            browser.close()

    print()
    print("SKIP  microphone flow (needs a real device and a permission prompt)")
    print()
    if failures:
        print(f"{len(failures)} of {checks} checks failed:")
        for failure in failures:
            print(f"  - {failure}")
        return 1
    print(f"All {checks} checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
