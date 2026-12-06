"""Rebuild the offline media-browser regression page from the current sources.
Run: python scripts/build-media-test.py
No third-party Python package or network access is required.
"""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'tests' / 'media-browser.html'


def media_uri(name, mime):
    return f'data:{mime};base64,' + base64.b64encode((ROOT / 'media' / name).read_bytes()).decode('ascii')


def inline_script(path):
    return '<script>' + path.read_text().replace('</script', '<\\/script') + '</script>'


def build():
    css = (ROOT / 'pds.css').read_text().replace('</style', '<\\/style')
    html = '''<!doctype html><html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PDS 2.1 媒體實測</title><style>''' + css + '''
body{font:16px/1.55 system-ui;margin:24px auto;padding:0 16px;max-width:860px}main{max-width:480px}#run{padding:12px 18px;min-height:44px;margin-bottom:16px;border:1px solid var(--line);background:var(--surface);border-radius:8px}pds-audio-player,pds-video-player{margin:18px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid var(--line);padding:12px;border-radius:10px}h1{font-size:24px}</style></head><body><h1>PDS 2.1 媒體瀏覽器實測</h1><p>測試將實際播放隨附的測試音訊與抽象影片。音訊不是族語；結果依此瀏覽器實際行為產生。</p><button id="run" disabled>載入媒體中…</button><main><pds-audio-player id="audio"></pds-audio-player><pds-video-player id="video" muted></pds-video-player></main><pre id="result" role="status">尚未執行。</pre>'''
    for name in ['pds-motion-clock.js', 'media-players.js', 'tests/media-browser-tests.js']:
        html += inline_script(ROOT / name)
    html += '<script>const a=document.getElementById("audio"),v=document.getElementById("video");'
    html += 'a.setMedia(' + json.dumps(media_uri('demo-voice.wav', 'audio/wav')) + ',"測試音訊（非族語）");'
    html += 'v.setMedia(' + json.dumps(media_uri('demo-video.mp4', 'video/mp4')) + ',"抽象測試影片");'
    html += '''const interval=setInterval(()=>{if(a.media.readyState>=2&&v.media.readyState>=2){clearInterval(interval);document.getElementById("run").disabled=false;document.getElementById("run").textContent="開始實際播放測試";}},100);document.getElementById("run").onclick=async()=>{document.getElementById("run").disabled=true;document.getElementById("result").textContent="測試執行中…";const report=await runPDSMediaTests(a,v);document.getElementById("result").textContent=JSON.stringify(report,null,2);document.getElementById("run").disabled=false;window.mediaTestReport=report;};</script></body></html>'''
    OUTPUT.write_text(html)
    print(f'{OUTPUT}: {OUTPUT.stat().st_size} bytes')


if __name__ == '__main__':
    build()
