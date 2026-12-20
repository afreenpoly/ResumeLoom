"""Run against a local preview built with VITE_PROVIDERS=OpenAI. All model calls intercepted."""

import json
import os

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"])
    page = b.new_page(viewport={"width": 1270, "height": 910})
    page.set_default_timeout(12000)
    page.on("dialog", lambda d: d.accept())
    seen = []

    def respond(route):
        seen.append(route.request.post_data_json)
        assert route.request.headers.get("authorization") == "Bearer dummy-session-key"
        route.fulfill(
            status=429,
            headers={"Access-Control-Allow-Origin": "*"},
            json={"detail": "quota"},
        )

    page.route("**/enhance", respond)
    page.goto("http://127.0.0.1:4173/")

    def click(t):
        page.get_by_role("button", name=t, exact=True).first.click()

    page.get_by_text("Try this example", exact=False).click()
    click("Review")
    page.get_by_text("Enhanced mode", exact=True).click()
    page.get_by_label("Session key").fill("dummy-session-key")
    page.get_by_role("checkbox").check()
    click("Send once")
    expect(page.get_by_role("alert")).to_contain_text("Quota")
    assert len(seen) == 1 and "Maya" not in str(seen)
    page.get_by_title("Settings", exact=True).click()
    with page.expect_download() as backup:
        click("Download backup")
    data = backup.value.path().read_text()
    assert "dummy-session-key" not in data and json.loads(data)["version"] == 2
    assert "dummy-session-key" not in page.evaluate(
        "JSON.stringify([localStorage,sessionStorage])"
    )
    page.get_by_label("Restore JSON").set_input_files(
        {"name": "backup.json", "mimeType": "application/json", "buffer": data.encode()}
    )
    click("Replace")
    page.reload()
    click("Review")
    page.get_by_text("Enhanced mode", exact=True).click()
    expect(page.get_by_label("Session key")).to_have_value("")
    b.close()
    print(
        "PASS per-request consent, quota handling, key exclusion, backup restore and reload"
    )
