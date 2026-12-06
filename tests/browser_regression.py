"""Real-browser regression. Install Playwright/Chromium in your test environment.
No install, deployment, external source or FPS result is fabricated by this script.
"""
from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "test-results"
OUT.mkdir(exist_ok=True)
report = {"version": "2.8.0", "browser": "not-started", "errors": [], "layouts": [], "measurements": []}

with sync_playwright() as pw:
    executable = os.environ.get("PDS_CHROMIUM")
    options = {"headless": True}
    if executable:
        options["executable_path"] = executable
    try:
        browser = pw.chromium.launch(**options)
    except Exception as error:
        report.update(status="not_run", reason="No runnable Chromium in this environment", launch_error=str(error).splitlines()[0])
        (OUT / "browser.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
        print(json.dumps(report, ensure_ascii=False, indent=2))
        raise SystemExit(2)
    report.update(status="running", browser=browser.version)
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page.on("pageerror", lambda error: report["errors"].append(str(error)))
    page.set_content((ROOT / "index.html").read_text(), wait_until="load")
    page.wait_for_function("window.PDSCatalog && window.PDSMotionClock")
    counts = page.evaluate("({svg:PDSCatalog.items.length,ui:PDSCatalog.uis.length,motion:PDSCatalog.motions.length})")
    assert counts == {"svg": 250, "ui": 175, "motion": 32}, counts
    report["catalog"] = counts
    for theme in ("light", "dark"):
        for width in (320, 360, 390, 768, 1024, 1440):
            page.set_viewport_size({"width": width, "height": 1000})
            page.evaluate("theme=>document.documentElement.dataset.theme=theme", theme)
            for section in ("ui", "domain", "cms", "android", "icons", "assets", "extension", "motion", "media"):
                page.evaluate("section=>PDSCatalog.selectSection(section)", section)
                page.wait_for_timeout(60)
                geometry = page.evaluate("({width:innerWidth,scroll:document.documentElement.scrollWidth})")
                assert geometry["scroll"] <= geometry["width"] + 1, (theme, width, section, geometry)
                report["layouts"].append({"theme": theme, "width": width, "section": section, **geometry})
    page.set_viewport_size({"width": 1440, "height": 1000})
    page.evaluate("PDSCatalog.selectSection('motion')")
    page.select_option("#motion-mode", "full")
    page.locator("#catalog").scroll_into_view_if_needed()
    page.locator("#play-all").click()
    result = page.evaluate("PDSMotionClock.measure(5000)")
    report["measurements"].append({"scenario": "visible motion cards", **result})
    page.evaluate("PDSCatalog.selectSection('ui')")
    page.wait_for_timeout(80)
    # These are actual render captures, created only after a real browser starts.
    for theme in ("light", "dark"):
        page.evaluate("theme=>document.documentElement.dataset.theme=theme", theme)
        page.screenshot(path=str(OUT / ("catalog-" + theme + ".png")), full_page=True)
    page.select_option("#motion-mode", "off")
    page.wait_for_timeout(80)
    off = page.evaluate("PDSMotionClock.getStats()")
    assert off["effectiveMode"] == "off", off
    assert off["activeSubscriptions"] == 0, off
    report["offMode"] = off
    page.select_option("#motion-mode", "full")
    page.evaluate("PDSCatalog.selectSection('media')")
    page.add_script_tag(content=(ROOT / "tests/media-browser-tests.js").read_text())
    report["media"] = page.evaluate("runPDSMediaTests(document.querySelector('#voice'),document.querySelector('#video'))")
    browser.close()
report["status"] = "passed" if not report["errors"] and report.get("media",{}).get("passed") else "failed"
(OUT / "browser.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(report, ensure_ascii=False, indent=2))
raise SystemExit(report["status"] != "passed")
