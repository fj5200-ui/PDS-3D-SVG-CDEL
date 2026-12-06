'use strict';
// Unit checks for motion precedence using small DOM doubles. These are not
// layout, media playback, frame-rate, or browser-rendering tests.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function setup(globalMode='full') {
  class Element {
    constructor() {
      this.parentElement = null;
      this.root = {};
      this.attributes = new Map();
      this.dataset = {};
      this.classes = new Set();
      this.classList = {contains: value => this.classes.has(value), add: value => this.classes.add(value), remove: value => this.classes.delete(value)};
    }
    attachShadow() { this.shadowRoot = {getElementById: () => null}; return this.shadowRoot; }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    removeAttribute(name) { this.attributes.delete(name); }
    getRootNode() { return this.root; }
  }
  const elements = new Map();
  const context = {HTMLElement: Element, customElements: {get: key => elements.get(key), define: (key, value) => elements.set(key, value)}, window: globalMode === null ? {} : {PDSMotionClock: {getStats: () => ({effectiveMode:globalMode})}}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../media-players.js'),'utf8'), context);
  const Audio = elements.get('pds-audio-player');
  const audio = new Audio();
  audio.reduce = {matches:false};
  let resetCount = 0;
  audio.resetSignal = () => resetCount++;
  return {audio, Element, setGlobal: value => globalMode=value, resetCount: () => resetCount};
}

test('local off remains off while the global clock is full', () => {
  const s=setup('full'), scope=new s.Element();
  scope.setAttribute('data-pds-motion','off'); s.audio.parentElement=scope;
  assert.equal(s.audio.applyMotionMode('full'),'off');
  assert.equal(s.audio.dataset.motion,'off'); assert.equal(s.resetCount(),1);
});

test('reduced ancestor class suppresses decorative media movement', () => {
  const s=setup('full'), scope=new s.Element(); scope.classList.add('reduced'); s.audio.parentElement=scope;
  assert.equal(s.audio.resolveMotionMode(),'reduced');
  scope.classList.remove('reduced'); assert.equal(s.audio.resolveMotionMode(),'full');
});

test('an inner full setting cannot weaken an ancestor off or global reduced', () => {
  const s=setup('full'), scope=new s.Element(); s.audio.parentElement=scope;
  s.audio.setAttribute('data-pds-motion','full'); scope.setAttribute('data-pds-motion','off');
  assert.equal(s.audio.resolveMotionMode(),'off');
  scope.removeAttribute('data-pds-motion'); s.setGlobal('reduced');
  assert.equal(s.audio.resolveMotionMode(),'reduced');
});

test('scope precedence crosses a composed Shadow DOM boundary', () => {
  const s=setup('full'), host=new s.Element(); host.setAttribute('data-pds-motion','reduced');
  s.audio.root={host}; assert.equal(s.audio.resolveMotionMode(),'reduced');
  host.setAttribute('data-pds-motion','off'); assert.equal(s.audio.resolveMotionMode(),'off');
});

test('scope restrictions do not mutate the shared clock or sibling component', () => {
  const s=setup('full'), scope=new s.Element(); scope.setAttribute('data-pds-motion','off'); s.audio.parentElement=scope;
  s.audio.applyMotionMode();
  const sibling = new s.audio.constructor(); sibling.reduce={matches:false};
  assert.equal(sibling.resolveMotionMode(),'full');
  assert.equal(s.audio.resolveMotionMode(),'off');
});

test('without a shared clock the operating-system preference is the base policy', () => {
  const s=setup(null); s.audio.reduce.matches=true;
  assert.equal(s.audio.resolveMotionMode(),'reduced');
  s.audio.reduce.matches=false; assert.equal(s.audio.resolveMotionMode(),'full');
});
