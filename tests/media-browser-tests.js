/* Optional in-browser regression suite. Pass two isolated, loaded media components.
   Starts actual media playback; call from an explicit user gesture. Test results are
   real browser observations, not expected-result fixtures. */
window.runPDSMediaTests = async function runPDSMediaTests(audio, video) {
  const report = { environment: navigator.userAgent, sampledAt: new Date().toISOString(), tests: [], errors: [] };
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const wait = async (predicate, name, timeout = 5000) => {
    const start = performance.now();
    while (!predicate()) { if (performance.now() - start > timeout) throw new Error(name + ': timeout'); await delay(25); }
  };
  const check = (name, pass, detail = {}) => { report.tests.push({ name, pass: Boolean(pass), ...detail }); if (!pass) throw new Error(name); };
  const initialMode = window.PDSMotionClock?.getStats().mode;
  const previousLoop = video.media.loop;
  try {
    await wait(() => audio.media.readyState >= 2 && video.media.readyState >= 2, 'media ready');
    check('real media duration', audio.media.duration > 0 && video.media.duration > 0, { audioDuration: audio.media.duration, videoDuration: video.media.duration });
    check('compact audio', audio.getBoundingClientRect().height <= 120, { height: audio.getBoundingClientRect().height });
    audio.$('waveButton').click();
    await wait(() => !audio.media.paused && audio.media.currentTime > .1, 'wave playback');
    await wait(() => audio.$('wave').getAttribute('d').includes('Q'), 'live audio signal');
    check('wave click starts actual audio', audio.$('waveButton').getAttribute('aria-pressed') === 'true');
    audio.$('waveButton').click();
    await wait(() => audio.media.paused, 'wave pause');
    check('pause stops signal', audio.$('wave').getAttribute('d') === 'M0 20H320');
    audio.$('rateButton').click();
    audio.$('rateMenu').querySelector('[data-rate="1.5"]').click();
    check('speed selection', audio.media.playbackRate === 1.5 && audio.$('rateMenu').hidden);
    if (window.PDSMotionClock) {
      PDSMotionClock.setMode('off');
      const start = audio.media.currentTime;
      await audio.play();
      await wait(() => audio.media.currentTime > start + .1, 'reduced mode media');
      check('off retains audio playback, removes live animation', audio.$('wave').getAttribute('d') === 'M0 20H320');
      audio.pause();
      PDSMotionClock.setMode('full');
    }
    const scope = audio.parentElement;
    const originalScopeMode = scope.getAttribute('data-pds-motion');
    const originalHostMode = audio.getAttribute('data-pds-motion');
    const originallyReduced = scope.classList.contains('reduced');
    try {
      audio.setAttribute('data-pds-motion', 'full');
      scope.setAttribute('data-pds-motion', 'off');
      await wait(() => audio.dataset.motion === 'off', 'local off mode');
      const start = audio.media.currentTime;
      await audio.play(); await wait(() => audio.media.currentTime > start + .1, 'local off media playback');
      check('local off survives global full and keeps playback', audio.$('wave').getAttribute('d') === 'M0 20H320' && !audio.media.paused);
      scope.removeAttribute('data-pds-motion'); scope.classList.add('reduced');
      await wait(() => audio.dataset.motion === 'reduced', 'local reduced class');
      check('ancestor reduced class suppresses signal', audio.$('wave').getAttribute('d') === 'M0 20H320');
    } finally {
      audio.pause();
      if (originalScopeMode === null) scope.removeAttribute('data-pds-motion'); else scope.setAttribute('data-pds-motion', originalScopeMode);
      if (originalHostMode === null) audio.removeAttribute('data-pds-motion'); else audio.setAttribute('data-pds-motion', originalHostMode);
      scope.classList.toggle('reduced', originallyReduced);
    }
    video.media.loop = true;
    await video.play(); video.media.focus(); video.scheduleHide(120);
    await wait(() => video.$('player').classList.contains('controls-hidden'), 'video control hide');
    check('playing video hides controls', !video.media.paused);
    // Synthetic pointer event checks the handler; a physical-touch pass is still required.
    video.media.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, composed: true }));
    video.media.click();
    check('first touch handler reveals without pausing', !video.media.paused && !video.$('player').classList.contains('controls-hidden'));
    video.$('rateButton').focus(); video.scheduleHide(80); await delay(130);
    check('keyboard focus preserves controls', !video.$('player').classList.contains('controls-hidden'));
    video.media.focus(); video.media.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true, composed: true }));
    await wait(() => video.media.paused, 'keyboard video pause');
    check('space key handler pauses video', !video.$('player').classList.contains('controls-hidden'));
    const originalTheme = audio.getAttribute('theme');
    audio.setAttribute('theme', 'light'); const light = getComputedStyle(audio.$('player')).backgroundColor;
    audio.setAttribute('theme', 'dark'); const dark = getComputedStyle(audio.$('player')).backgroundColor;
    check('light and dark surfaces differ', light !== dark, { light, dark });
    if (originalTheme) audio.setAttribute('theme', originalTheme); else audio.removeAttribute('theme');
    const root = document.documentElement, originalPageTheme = root.getAttribute('data-theme');
    const previousStatus = audio.$('status').textContent, wasError = audio.$('status').classList.contains('error');
    try {
      audio.removeAttribute('theme'); root.setAttribute('data-theme', 'dark'); audio.setStatus('錯誤對比檢查', true);
      const expected = document.createElement('span'); expected.style.color = 'var(--red)'; document.body.append(expected);
      const inheritedRed = getComputedStyle(expected).color, actual = getComputedStyle(audio.$('status')).color;
      expected.remove();
      check('manual page theme updates error color', actual === inheritedRed, { actual, inheritedRed });
    } finally {
      if (originalPageTheme === null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', originalPageTheme);
      if (originalTheme) audio.setAttribute('theme', originalTheme); else audio.removeAttribute('theme');
      audio.setStatus(previousStatus, wasError);
    }
    const originalParent = audio.parentElement, after = audio.nextSibling;
    const oldContext = audio.ctx;
    audio.remove();
    check('detach releases runtime', !audio.ready && !audio.ctx && !audio._unsubscribe && audio.raf === 0 && audio.url === null);
    await wait(() => !oldContext || oldContext.state === 'closed', 'context closed');
    originalParent.insertBefore(audio, after);
    await wait(() => audio.media.readyState >= 2, 'reconnect media');
    await audio.play(); await wait(() => !audio.media.paused && audio.media.currentTime > .1, 'reconnect play'); audio.pause();
    check('reconnected element plays actual source', true);
  } catch (error) { report.errors.push({ name: error.name, message: error.message }); }
  finally {
    audio.pause(); video.pause(); video.media.loop = previousLoop;
    if (window.PDSMotionClock) PDSMotionClock.setMode(initialMode || 'system');
  }
  report.passed = report.errors.length === 0 && report.tests.every(test => test.pass);
  report.limitations = ['Headless or automation results do not certify hardware-painted FPS.', 'Synthetic key/pointer checks do not replace physical device interaction testing.', 'Cross-browser and assistive-technology checks are separate gates.'];
  return report;
};
