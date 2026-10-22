"""Shared helpers for the Playwright checks: local static server + browser launch."""
from __future__ import annotations

import functools
import http.server
import threading
from pathlib import Path

from playwright.sync_api import Browser, Playwright

ROOT = Path(__file__).resolve().parent.parent


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass


class Site:
    """Serve the repository root over HTTP for the duration of a test."""

    def __init__(self) -> None:
        handler = functools.partial(_QuietHandler, directory=str(ROOT))
        self._httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)

    def __enter__(self) -> "Site":
        self._thread.start()
        return self

    def __exit__(self, *exc_info: object) -> None:
        self._httpd.shutdown()
        self._httpd.server_close()
        self._thread.join(timeout=5)

    @property
    def index_url(self) -> str:
        return f"http://127.0.0.1:{self._httpd.server_address[1]}/index.html"


def launch_browser(playwright: Playwright) -> Browser:
    """Prefer Playwright's bundled Chromium, fall back to installed Chrome/Edge."""
    try:
        return playwright.chromium.launch()
    except Exception as first_error:
        for channel in ("chrome", "msedge"):
            try:
                return playwright.chromium.launch(channel=channel)
            except Exception:
                continue
        raise RuntimeError(
            "No Playwright Chromium, Chrome, or Edge browser is available. "
            "Run: python -m playwright install chromium"
        ) from first_error
