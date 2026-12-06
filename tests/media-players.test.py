"""Real Chromium checks. Requires Python Playwright and its Chromium browser.
Run: python tests/media-players.test.py
Optional PDS_BROWSER_PATH overrides Chromium binary; no HTTP server required.
"""
import base64
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'tests' / 'results'
OUT.mkdir(exist_ok=True)


def data_uri(name, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode((ROOT / 'media' / name).read_bytes()).decode()


def run():
    results = {'tests': [], 'errors': [], 'environment': {}}
    with sync_playwright() as p:
        launch = {'headless': True, 'args': ['--no-sandbox', '--autoplay-policy=no-user-gesture-required']}
        if os.environ.get('PDS_BROWSER_PATH'):
            launch['executable_path'] = os.environ['PDS_BROWSER_PATH']
        browser = p.chromium.launch(**launch)
        context = browser.new_context(viewport={'width': 1000, 'height': 900}, has_touch=True)
        page = context.new_page()
        page.on('pageerror', lambda err: results['errors'].append(str(err)))
        results['environment'] = {'browser': browser.version, 'headless': True, 'viewport': '1000x900', 'painted_fps_claim': False}
        page.set_content('<!doctype html><html lang="zh-Hant"><head><meta charset="UTF-8"></head><body style="margin:16px;font-family:system-ui"><main style="max-width:480px"><pds-audio-player id="a"></pds-audio-player><div style="height:24px"></div><pds-video-player id="v" loop muted></pds-video-player></main></body></html>')
        clock = ROOT / 'pds-motion-clock.js'
        if clock.exists():
            page.add_script_tag(content=clock.read_text())
        page.add_script_tag(content=(ROOT / 'media-players.js').read_text())
        wave = page.locator('pds-audio-player #waveButton')
        page.evaluate('([audio,video])=>{window.events=[];document.addEventListener("pds-media-state",e=>events.push(e.detail.state));document.getElementById("a").setMedia(audio,"測試音訊（非族語）");document.getElementById("v").setMedia(video,"抽象測試影片");}', [data_uri('demo-voice.wav', 'audio/wav'), data_uri('demo-video.mp4', 'video/mp4')])
        page.wait_for_function('document.getElementById("a").peaks.length===96 && document.getElementById("v").media.readyState>=2')
        assert page.evaluate('document.getElementById("a").getBoundingClientRect().height') <= 120
        results['tests'].append({'name': 'real-source-load', 'audioPeaks': 96, 'videoDuration': page.evaluate('document.getElementById("v").media.duration')})
        wave.click()
        page.wait_for_function('!document.getElementById("a").media.paused && document.getElementById("a").media.currentTime > .2')
        page.wait_for_function('document.getElementById("a").$("wave").getAttribute("d").includes("Q")')
        assert page.evaluate('document.getElementById("a").$("waveButton").getAttribute("aria-pressed")') == 'true'
        results['tests'].append({'name': 'wave-click-play', 'currentTime': page.evaluate('document.getElementById("a").media.currentTime')})
        wave.press('Space')
        page.wait_for_function('document.getElementById("a").media.paused')
        assert page.evaluate('document.getElementById("a").$("wave").getAttribute("d")') == 'M0 20H320'
        results['tests'].append({'name': 'keyboard-pause', 'passed': True})
        page.locator('pds-audio-player #rateButton').click()
        page.locator('pds-audio-player [data-rate="1.5"]').click()
        assert page.evaluate('document.getElementById("a").media.playbackRate') == 1.5
        assert page.evaluate('document.getElementById("a").$("rateMenu").hidden')
        results['tests'].append({'name': 'speed-inside-player', 'playbackRate': 1.5})
        if clock.exists():
            page.evaluate('PDSMotionClock.setMode("off")')
            wave.click()
            page.wait_for_function('document.getElementById("a").media.currentTime > .6')
            assert page.evaluate('document.getElementById("a").$("wave").getAttribute("d")') == 'M0 20H320'
            results['tests'].append({'name': 'off-keeps-media-playing', 'passed': not page.evaluate('document.getElementById("a").media.paused')})
            page.evaluate('PDSMotionClock.setMode("full")')
            page.wait_for_function('document.getElementById("a").$("wave").getAttribute("d").includes("Q")')
        page.evaluate('document.getElementById("a").pause()')
        # A local Blob must revoke its URL on detach and create a fresh one on reconnect.
        page.evaluate('async()=>{const a=document.getElementById("a");await a.setMedia(await(await fetch(a.media.src)).blob(),"Blob 測試");window.saved=a;window.previousURL=a.url;window.previousContext=a.ctx;a.remove();}')
        assert page.evaluate('!saved.ready && saved.ctx===null && saved.url===null && !saved._unsubscribe && saved.raf===0')
        page.wait_for_function('previousContext.state === "closed"')
        page.evaluate('document.querySelector("main").prepend(saved)')
        page.wait_for_function('saved.ready && saved.peaks.length===96 && saved.media.readyState>=2')
        assert page.evaluate('saved.url !== previousURL && saved.url.startsWith("blob:")')
        wave.click()
        page.wait_for_function('!saved.media.paused && saved.media.currentTime>.1')
        saved_height = page.evaluate('saved.getBoundingClientRect().height')
        page.evaluate('saved.pause()')
        results['tests'].append({'name': 'detach-reconnect', 'passed': True, 'height': saved_height})
        # Rapid asynchronous play requests can be cancelled before AudioContext.resume resolves.
        page.evaluate('async()=>{const a=saved;const original=a.ctx.resume.bind(a.ctx);a.ctx.resume=()=>new Promise(resolve=>setTimeout(()=>original().then(resolve),120));a.toggle();a.toggle();await new Promise(resolve=>setTimeout(resolve,200));a.ctx.resume=original;}')
        assert page.evaluate('saved.media.paused')
        results['tests'].append({'name': 'rapid-toggle-cancels-pending-play', 'passed': True})
        page.locator('pds-video-player #center').click()
        page.wait_for_function('!document.getElementById("v").media.paused')
        page.mouse.move(900, 800)
        page.wait_for_function('document.getElementById("v").$("player").classList.contains("controls-hidden")')
        results['tests'].append({'name': 'video-auto-hide', 'passed': True})
        # First touch reveals controls without pausing the video.
        page.locator('pds-video-player #media').tap(position={'x': 100, 'y': 90})
        assert not page.evaluate('document.getElementById("v").media.paused')
        assert not page.evaluate('document.getElementById("v").$("player").classList.contains("controls-hidden")')
        results['tests'].append({'name': 'touch-reveal-does-not-pause', 'passed': True})
        page.locator('pds-video-player #rateButton').focus()
        page.wait_for_timeout(1800)
        assert not page.evaluate('document.getElementById("v").$("player").classList.contains("controls-hidden")')
        results['tests'].append({'name': 'video-focused-controls-stay-visible', 'passed': True})
        page.locator('pds-video-player #media').focus()
        page.locator('pds-video-player #media').press('Space')
        assert page.evaluate('document.getElementById("v").media.paused')
        assert not page.evaluate('document.getElementById("v").$("player").classList.contains("controls-hidden")')
        results['tests'].append({'name': 'video-keyboard-pause', 'passed': True})
        # Import a small valid WebVTT fixture through the public API.
        page.evaluate('document.getElementById("v").setCaptions(new Blob(["WEBVTT\\n\\n00:00:00.000 --> 00:00:03.000\\n測試字幕\\n"],{type:"text/vtt"}),"測試字幕")')
        page.wait_for_function('!document.getElementById("v").$("cc").disabled')
        assert page.evaluate('document.getElementById("v").media.textTracks[0].mode') == 'showing'
        page.locator('pds-video-player #cc').click()
        assert page.evaluate('document.getElementById("v").media.textTracks[0].mode') == 'hidden'
        results['tests'].append({'name': 'webvtt-caption-toggle', 'passed': True})
        themes = {}
        for theme in ['light', 'dark']:
            page.evaluate('(t)=>document.querySelectorAll("pds-audio-player,pds-video-player").forEach(p=>p.setAttribute("theme",t))', theme)
            themes[theme] = page.evaluate('getComputedStyle(saved.$("player")).backgroundColor')
            page.screenshot(path=str(OUT / f'media-{theme}.png'), full_page=True)
        assert themes['light'] != themes['dark']
        results['tests'].append({'name': 'theme-surfaces', 'values': themes})
        responsive = []
        for width in [320, 360, 390, 768, 1024, 1440]:
            page.set_viewport_size({'width': width, 'height': 900})
            size = page.evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth,audio:saved.getBoundingClientRect().height,video:document.getElementById("v").getBoundingClientRect().width})')
            assert size['scroll'] <= width + 1, size
            assert size['audio'] <= 120
            responsive.append(size)
        results['tests'].append({'name': 'responsive-no-horizontal-overflow', 'widths': responsive})
        page.set_viewport_size({'width': 320, 'height': 900})
        page.screenshot(path=str(OUT / 'media-mobile.png'), full_page=True)
        # Source attribute changes and unsupported data are visible error states, not fake playback.
        page.evaluate('saved.setAttribute("src","data:audio/wav;base64,AAAA")')
        page.wait_for_function('saved.state === "error"')
        assert page.evaluate('saved.$("status").classList.contains("error")')
        results['tests'].append({'name': 'source-attribute-and-error-state', 'passed': True})
        assert not results['errors'], results['errors']
        results['passed'] = True
        context.close()
        browser.close()
    (OUT / 'media-QA.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))
    print(json.dumps(results, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    run()
