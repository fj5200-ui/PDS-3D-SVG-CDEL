"""Validate the actual package, including all SVG variants and generated HTML.
This is a source/structure test. It does not measure rendering or physical FPS.
"""
from pathlib import Path
import json
import re
import subprocess
from lxml import etree, html

ROOT = Path(__file__).resolve().parents[1]
version = json.loads((ROOT / "package.json").read_text())["version"]
version_label = "V" + version.replace("-rc.", " RC")
report = {"kind": "source-and-structure", "version": version, "errors": []}


def check(condition, message):
    if not condition:
        report["errors"].append(message)


assets = json.loads((ROOT / "manifest.json").read_text())
uis = json.loads((ROOT / "ui-manifest.json").read_text())
motions = json.loads((ROOT / "ui-motion-manifest.json").read_text())
check(len(assets) == 250, "Expected 250 original SVG assets")
check(len(uis) == 175, "Expected 175 existing UI components")
check(len(motions) == 32, "Expected 32 existing motion examples")
check(len({x["id"] for x in assets}) == len(assets), "Duplicate SVG asset ids")
check(len({x["id"] for x in uis}) == len(uis), "Duplicate UI component ids")
for item in assets:
    for key in ("file", "light", "dark"):
        check((ROOT / item[key]).is_file(), item["id"] + " missing " + key)
    check(item["motion"]["targetFps"] == 60, item["id"] + " still has a different FPS target")
    check(item["motion"]["fpsTolerance"] == 5, item["id"] + " missing FPS tolerance")
    check(not re.search(r"服飾|背心|長裙|短裙|披肩|上衣|長褲", item["name"]), item["id"] + " contains excluded attire")

svg_files = sorted(ROOT.rglob("*.svg"))
parser = etree.XMLParser(resolve_entities=False, no_network=True)
for path in svg_files:
    relative = str(path.relative_to(ROOT))
    try:
        element = etree.fromstring(path.read_bytes(), parser)
        check(etree.QName(element).localname == "svg", relative + " does not have SVG root")
        forbidden = element.xpath('.//*[local-name()="script" or local-name()="image" or local-name()="foreignObject"]')
        check(not forbidden, relative + " embeds forbidden non-vector content")
        identifiers = element.xpath('//@id')
        check(len(identifiers) == len(set(identifiers)), relative + " has duplicate ids")
        for node in element.iter():
            if not isinstance(node.tag, str):
                continue
            for name, value in node.attrib.items():
                check(not etree.QName(name).localname.lower().startswith("on"), relative + " has event attribute")
                if etree.QName(name).localname == "href":
                    check(value.startswith("#"), relative + " has external href")
        if relative.startswith("themes/light/"):
            check(element.get("data-pds-theme") == "light", relative + " missing fixed light theme")
        if relative.startswith("themes/dark/"):
            check(element.get("data-pds-theme") == "dark", relative + " missing fixed dark theme")
    except Exception as error:
        report["errors"].append(relative + ": " + str(error))

diamond_paths = {"M10 0 20 10 10 20 0 10Z", "M10 0L20 10L10 20L0 10Z", "M20 1 39 20 20 39 1 20Z"}
for item in uis:
    path = ROOT / item["file"]
    check(path.is_file(), item["id"] + " missing UI fragment")
    fragment = html.fragment_fromstring(path.read_text(), create_parent="div")
    check(not fragment.xpath(".//script"), item["id"] + " unexpected inline script")
    for button in fragment.xpath('.//button|.//*[@role="tab"]'):
        check(not button.xpath('.//*[contains(concat(" ",normalize-space(@class)," ")," diamond ")]'), item["id"] + " diamond button class")
        for node in button.xpath(".//svg//path"):
            check(node.get("d", "") not in diamond_paths, item["id"] + " diamond decoration inside button")
    check(set(item["themeModes"]) == {"light", "dark"}, item["id"] + " missing themes")

standalone = (ROOT / "index.html").read_text()
check("__PDS_SCRIPTS__" not in standalone and "__PDS_CSS__" not in standalone, "Unresolved build placeholders")
check("__PDS_VERSION_LABEL__" not in standalone and f"<title>卑南族 PDS 3D SVG 元件與動效擴充庫 {version_label}</title>" in standalone and f"PDS / 2D + 3D EXTENSION {version_label}" in standalone, "Wrong catalog version")
check(f'const catalogVersion="{version}";' in standalone, "Wrong performance export version")
check("120 FPS 設計目標" not in standalone, "Old 120 FPS user-facing goal")
check('id="motion-mode"' in standalone and 'id="perf-measure"' in standalone, "Missing motion/measurement controls")
check('id="reduce"' not in standalone, "Obsolete motion control in template")
scripts = re.findall(r"<script(?:\s[^>]*)?>(.*?)</script>", standalone, re.S)
for index, source in enumerate(scripts):
    result = subprocess.run(["node", "--check"], input=source, text=True, capture_output=True)
    check(result.returncode == 0, f"Inline script {index}: {result.stderr}")
report.update(svg_files=len(svg_files), assets=len(assets), ui_fragments=len(uis), motions=len(motions), unique_catalog_items=len(assets)+len(uis)+len(motions)+2, inline_scripts_checked=len(scripts), browser_validation="not performed by this test")
(ROOT / "test-results").mkdir(exist_ok=True)
(ROOT / "test-results/assets.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(report, ensure_ascii=False, indent=2))
raise SystemExit(bool(report["errors"]))
