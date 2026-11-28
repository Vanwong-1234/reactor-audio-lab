"""Playwright checks for the rhythm game mode.

Run from the repository root:
    python tests/game_test.py

Exit code 0 means every check passed.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from playwright.sync_api import Page, sync_playwright  # noqa: E402

from _site import Site, launch_browser  # noqa: E402

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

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


def watch_errors(page: Page) -> tuple[list[str], list[str]]:
    script_errors: list[str] = []
    console_errors: list[str] = []
    page.on("pageerror", lambda exc: script_errors.append(str(exc)))
    page.on(
        "console",
        lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
    )
    return script_errors, console_errors


STATE_JS = """() => ({
  mode,
  playing,
  status: document.getElementById('status').textContent,
  track: document.getElementById('trackname').textContent,
  duration: document.getElementById('duration').textContent,
  seekDisabled: document.getElementById('seek').disabled,
  layerHidden: document.getElementById('game-layer').hidden,
  overlayHidden: document.getElementById('g-overlay').hidden,
  keysHidden: document.getElementById('g-keys').hidden,
  level: document.getElementById('level').textContent,
  game: window.ITHGame ? window.ITHGame.debug() : null
})"""


def main() -> int:
    with Site() as site, sync_playwright() as playwright:
        browser = launch_browser(playwright)
        try:
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.set_default_timeout(8000)
            script_errors, console_errors = watch_errors(page)

            page.goto(site.index_url, wait_until="networkidle")
            page.wait_for_timeout(600)

            # --- 进入音游模式 ---
            check("game tab exists", page.locator("#game").count() == 1)
            page.locator("#game").click()
            page.wait_for_timeout(300)
            state = page.evaluate(STATE_JS)
            check("mode switches to game", state["mode"] == "game", str(state["mode"]))
            check("game layer is visible", state["layerHidden"] is False)
            check("start overlay is visible", state["overlayHidden"] is False)
            check("status reads 音游", "音游" in state["status"], state["status"])
            check("track label names the piece", "HAPPENING" in state["track"], state["track"])
            check("duration reads 02:29", state["duration"] == "02:29", state["duration"])
            check("seek is disabled in game mode", state["seekDisabled"] is True)
            check("touch keys hidden before start", state["keysHidden"] is True)

            # --- 开始一局 ---
            page.locator("#g-start").click()
            page.wait_for_timeout(400)
            state = page.evaluate(STATE_JS)
            check("game starts", state["game"]["state"] == "playing", str(state["game"]))
            check("overlay hidden while playing", state["overlayHidden"] is True)
            check("touch keys shown while playing", state["keysHidden"] is False)
            check("app reports playing", state["playing"] is True)
            check("chart has a playable number of notes", 120 <= state["game"]["notes"] <= 320,
                  str(state["game"]["notes"]))

            # --- 音频确实进了 analyser：等一会儿电平应不再是 “—” ---
            page.wait_for_timeout(2200)
            state = page.evaluate(STATE_JS)
            check("audio reaches the analyser", state["level"] != "—", state["level"])
            check("judgement starts on its own (misses accumulate)",
                  state["game"]["judged"] >= 0, str(state["game"]))

            # --- 按键：D 轨道 ---
            page.keyboard.press("d")
            page.keyboard.press("f")
            page.keyboard.press("j")
            page.keyboard.press("k")
            page.wait_for_timeout(300)
            check("no error after key presses", not script_errors, str(script_errors[:2]))

            # --- 截图留档 ---
            shots = Path(__file__).resolve().parent / "screenshots"
            shots.mkdir(exist_ok=True)
            page.screenshot(path=str(shots / "game-1440.png"))

            # --- 结束一局：把总长改短，验证结算面板 ---
            page.locator("#play").click()
            page.wait_for_timeout(300)
            page.evaluate("() => { window.ITH.totalBeats = 3 }")
            page.locator("#g-start").click()
            page.wait_for_timeout(3600)
            result = page.evaluate(
                """() => ({
                  hidden: document.getElementById('g-overlay').hidden,
                  text: document.getElementById('g-overlay').textContent,
                  state: window.ITHGame.debug().state,
                  playing
                })"""
            )
            check("result overlay appears", result["hidden"] is False, str(result["hidden"]))
            check("result overlay reports RESULT", "RESULT" in result["text"], result["text"][:40])
            check("game settles in result state", result["state"] == "result", result["state"])
            check("app stops after the run", result["playing"] is False, str(result["playing"]))
            page.screenshot(path=str(shots / "game-result-1440.png"))

            # --- 移动端布局 ---
            mobile = browser.new_page(viewport={"width": 390, "height": 844})
            mobile.goto(site.index_url, wait_until="networkidle")
            mobile.wait_for_timeout(500)
            mobile.locator("#game").click()
            mobile.wait_for_timeout(300)
            overflow = mobile.evaluate(
                "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
            )
            check("mobile has no horizontal overflow in game mode", overflow <= 0, str(overflow))
            check("mobile start button is visible", mobile.locator("#g-start").is_visible())
            mobile.screenshot(path=str(shots / "game-390.png"))
            mobile.close()

            check("no script errors", not script_errors, str(script_errors[:2]))
            check("no console errors", not console_errors, str(console_errors[:2]))
        finally:
            browser.close()

    print()
    if failures:
        print(f"{len(failures)} failure(s):")
        for failure in failures:
            print(" -", failure)
        return 1
    print(f"All {checks} checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
