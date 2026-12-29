"""Optional UI test. Install playwright and run python -m playwright install chromium."""

import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

from agentrelay import core, server, workspace


def run():
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as p:
        root = Path(folder).resolve()
        workspace.initialize(root, "general", "Synthetic test")
        core.bind(root)
        with server.create_server(0) as http:
            thread = threading.Thread(target=http.serve_forever, daemon=True)
            thread.start()
            browser = p.chromium.launch()
            try:
                page = browser.new_page(viewport={"width": 1380, "height": 910})
                errors = []
                page.set_default_timeout(5000)
                page.on("pageerror", lambda err: errors.append(str(err)))
                page.on(
                    "console",
                    lambda entry: errors.append(entry.text) if entry.type == "error" else None,
                )
                page.goto(server.login_url(http))
                page.locator("#nav [data-arg=tasks]").click()
                page.locator('[data-do="compose"]:visible').first.click()
                for key, text in {"who": "Dev", "subject": "Demo", "note": "Sample"}.items():
                    page.locator("#" + key).fill(text)
                page.locator("#composer button[type=submit]").click()
                assert "awb 'new' 'T001'" in page.locator("#out").inner_text()
                page.keyboard.press("Escape")
                core.run(["new", "T101", "-u", "Ada", "--title", "Import <sample>", "-m", "Review"])
                core.run(["claim", "T101", "-u", "Ada", "-m", "Started", "-r", "1"])
                page.locator("#reload").click()
                page.locator("[data-do=task][data-arg=T101]:visible").first.click()
                assert "Import <sample>" in page.locator("#detail").inner_text()
                page.keyboard.press("Escape")
                for key in ("tasks", "review", "team", "archive", "log", "home"):
                    tab = page.locator(f"#nav [data-arg={key}]")
                    tab.click()
                    assert page.locator("#title").inner_text() in tab.inner_text()
                for key in ("theme", "help", "handoff"):
                    page.locator(f"[data-do={key}]:visible").first.click()
                    page.locator("#drawer[open]").wait_for()
                    page.keyboard.press("Escape")
                assert not errors, errors
                print("Browser checks passed")
            finally:
                browser.close()
                http.shutdown()
                thread.join()


if __name__ == "__main__":
    run()
