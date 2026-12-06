#!/usr/bin/env python3
"""Build the offline catalog from editable sources; no downloads or deployment."""
from pathlib import Path
import base64
import csv
import json
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def text(name):
    return (ROOT / name).read_text(encoding="utf-8")


def javascript(source):
    return "<script>" + source.replace("</script", "<\\/script") + "</script>"


def build():
    subprocess.run(["node", str(ROOT / "scripts/build-integration.cjs")], check=True, cwd=ROOT)
    subprocess.run(["node", str(ROOT / "scripts/export-components.cjs")], check=True, cwd=ROOT)
    subprocess.run(["python3", str(ROOT / "scripts/build-registry.py")], check=True, cwd=ROOT)
    version = json.loads(text("package.json"))["version"]
    version_label = "V" + version.replace("-rc.", " RC")
    items = json.loads(text("manifest.json"))
    assets = {item["id"]: text(item["file"]) for item in items}
    animated = {item["id"]: text(item["motion"]["file"]) for item in items}
    line = {path.stem: path.read_text(encoding="utf-8") for path in (ROOT / "line").glob("*.svg")}
    pages = []
    if (ROOT / "page-index.csv").is_file():
        with (ROOT / "page-index.csv").open(encoding="utf-8-sig", newline="") as file:
            pages = list(csv.DictReader(file))
    data = {
        "catalogVersion": version, "registry": json.loads(text("component-registry.json")), "items": items, "assets": assets, "anim": animated, "line": line,
        "pages": pages, "playerSource": text("media-players.js"),
        "sequenceSource": text("pds-playback.js"),
        "practiceCues": json.loads(text("media/practice-cues.json")),
        "demoClips": [base64.b64encode((ROOT / f"media/demo-clip-{i}.wav").read_bytes()).decode("ascii") for i in range(1,4)],
        "cssSource": text("pds.css"), "uiSource": text("pds-components.js"),
        "motionSource": text("pds-motion.js"), "clockSource": text("pds-motion-clock.js"),
        "demoVoice": base64.b64encode((ROOT / "media/demo-voice.wav").read_bytes()).decode("ascii"),
        "demoVideo": base64.b64encode((ROOT / "media/demo-video.mp4").read_bytes()).decode("ascii"),
    }
    declarations = "\n".join("const " + name + "=" + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + ";" for name, value in data.items())
    modules = ["pds-motion-clock.js", "media-players.js", "pds-playback.js", "pds-components.js", "pds-motion.js"]
    if (ROOT / "pds-integrate.js").exists():
        modules.append("pds-integrate.js")
    scripts = "\n".join(javascript(text(name)) for name in modules)
    scripts += "\n" + javascript(declarations + "\n" + text("src/catalog.js") + "\n" + text("src/catalog-intake.js") + "\ninitialiseIntake();initialiseSharedTabs();initialiseSharedButtons();initialiseSharedInputs();initialiseSharedCards();initialiseSharedSelections();initialiseSharedRadio();initialiseSharedSelect();initialiseSharedMultiSelect();initialiseSharedDate();")
    output = text("src/catalog-shell.html").replace("__PDS_VERSION_LABEL__", version_label).replace("__PDS_CSS__", text("pds.css") + "\n" + text("styles/pds-catalog-intake.css")).replace("__PDS_SCRIPTS__", scripts).replace("__PDS_LOGO__", "data:image/png;base64," + base64.b64encode((ROOT / "brand/pinuyumayan-logo.png").read_bytes()).decode("ascii"))
    (ROOT / "index.html").write_text(output, encoding="utf-8")
    subprocess.run(["python3", str(ROOT / "scripts/build-media-test.py")], check=True, cwd=ROOT)
    print(json.dumps({"version": version, "html_bytes": len(output.encode("utf-8")), "svg": len(items), "ui": 175, "motion": 32, "media": 2, "unique_catalog_items": len(items) + 175 + 32 + 2}, ensure_ascii=False))


if __name__ == "__main__":
    build()
