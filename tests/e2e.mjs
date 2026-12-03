// End-to-end test for Blend Lab — run with `node tests/e2e.mjs`.
// Serves game/, drives it in headless Chrome over CDP with real keyboard
// events, plays a round for real, and writes screenshots/1-3.jpg.
// Exits non-zero on any failure.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORDS } from '../game/src/words.js';
import { createGame } from '../game/src/game.js';

const testsDir = dirname(fileURLToPath(import.meta.url));
const repo = join(testsDir, '..');
const shotsDir = join(repo, 'screenshots');
const CHROME = process.env.CHROME
  ?? join(process.env.HOME, '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
const SERVER_PORT = 8901;
const CDP_PORT = 9223;
const BASE = `http://127.0.0.1:${SERVER_PORT}`;

let passed = 0;
let failed = 0;
function check(name, cond, extra = '') {
  if (cond) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name} ${extra}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(fn, timeoutMs = 15000, label = 'condition') {
  const start = Date.now();
  for (;;) {
    try {
      if (await fn()) return;
    } catch {
      // Not ready yet.
    }
    if (Date.now() - start > timeoutMs) throw new Error(`timed out waiting for ${label}`);
    await sleep(200);
  }
}

// Minimal CDP client over Node's built-in WebSocket.
class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.eventWaiters = new Map();
    this.exceptions = [];
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        if (msg.method === 'Runtime.exceptionThrown') {
          this.exceptions.push(msg.params.exceptionDetails?.text ?? 'page exception');
        }
        const list = this.eventWaiters.get(msg.method) ?? [];
        for (const resolve of list) resolve(msg.params);
        this.eventWaiters.set(msg.method, []);
      }
    };
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  waitEvent(method, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no ${method} in ${timeoutMs}ms`)), timeoutMs);
      const list = this.eventWaiters.get(method) ?? [];
      list.push((params) => {
        clearTimeout(timer);
        resolve(params);
      });
      this.eventWaiters.set(method, list);
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(`page JS threw: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result.value;
  }

  async key(key, code, text, vk) {
    const base = { key, code, windowsVirtualKeyCode: vk };
    if (text !== undefined) base.text = text;
    await this.send('Input.dispatchKeyEvent', { ...base, type: 'keyDown' });
    await this.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
  }

  async typeLetter(ch) {
    const vk = ch.toUpperCase().charCodeAt(0);
    await this.key(ch, `Key${ch.toUpperCase()}`, ch, vk);
  }

  async pressEnter() {
    await this.key('Enter', 'Enter', '\r', 13);
  }

  async shot(url, file) {
    const loaded = this.waitEvent('Page.loadEventFired');
    await this.send('Page.navigate', { url });
    await loaded;
    await sleep(600);
    const res = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    writeFileSync(join(shotsDir, file), Buffer.from(res.data, 'base64'));
    console.log(`  shot ${file} written`);
  }
}

async function main() {
  mkdirSync(shotsDir, { recursive: true });

  const server = spawn('node', ['serve.ts', '--port', String(SERVER_PORT)], {
    cwd: repo,
    stdio: 'ignore',
  });
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    `--remote-debugging-port=${CDP_PORT}`,
    '--window-size=1280,800',
    'about:blank',
  ], { stdio: 'ignore' });

  try {
    await waitFor(async () => {
      const res = await fetch(`${BASE}/index.html`);
      return res.ok;
    }, 15000, 'server');
    console.log('server up');

    let targets;
    await waitFor(async () => {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      targets = await res.json();
      return targets.some((t) => t.type === 'page');
    }, 20000, 'chrome');
    const page = targets.find((t) => t.type === 'page');
    const cdp = new Cdp(page.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
    });
    console.log('chrome connected');

    // The three screenshots, from the deterministic ?shot= states.
    await cdp.shot(`${BASE}/?shot=start&seed=1`, '1-start.jpg');
    await cdp.shot(`${BASE}/?shot=play&seed=1`, '2-play.jpg');
    await cdp.shot(`${BASE}/?shot=end&seed=1`, '3-end.jpg');

    // A real playthrough: open with a fixed seed, start, type the blend.
    // The blend is looked up from the words the page itself shows.
    const loaded = cdp.waitEvent('Page.loadEventFired');
    await cdp.send('Page.navigate', { url: `${BASE}/?seed=1` });
    await loaded;
    await sleep(400);
    check('title screen shows first', await cdp.eval(
      `!document.getElementById('screen-start').hidden`,
    ));
    await cdp.eval(`document.getElementById('btn-start').click()`);
    await sleep(300);
    check('play screen shows after Start', await cdp.eval(
      `!document.getElementById('screen-play').hidden`,
    ));
    const shownA = await cdp.eval(`document.getElementById('word-a').textContent`);
    const shownB = await cdp.eval(`document.getElementById('word-b').textContent`);
    const expected = WORDS.find((w) => w.a === shownA && w.b === shownB);
    check('shown words are a pair from the bank', expected !== undefined, `(got ${shownA} + ${shownB})`);
    check('seeded first round matches the logic', expected !== undefined
      && expected.blend === createGame(WORDS, { seed: 1 }).rounds[0].blend);

    // One wrong guess first, then the right one.
    const wrong = expected.blend.split('').map((c) => (c === 'a' ? 'b' : 'a')).join('');
    for (const ch of wrong) await cdp.typeLetter(ch);
    await cdp.pressEnter();
    await sleep(300);
    check('wrong guess shows a retry message', await cdp.eval(
      `document.getElementById('message').textContent.includes('Not quite')`,
    ));
    for (const ch of expected.blend) await cdp.typeLetter(ch);
    await cdp.pressEnter();
    await sleep(300);
    check('correct guess shows the points message', await cdp.eval(
      `document.getElementById('message').textContent.includes('Correct!')`,
    ));
    check('score is above zero after a solve', await cdp.eval(
      `Number(document.getElementById('hud-score').textContent) > 0`,
    ));
    check('slots show the solved blend', await cdp.eval(
      `document.querySelectorAll('#slots .slot.correct').length === ${expected.blend.length}`,
    ));
    check('fact line appears on reveal', await cdp.eval(
      `document.getElementById('message').textContent.includes(${JSON.stringify(expected.fact.slice(0, 12))})`,
    ));
    await cdp.eval(`document.getElementById('btn-next').click()`);
    await sleep(300);
    check('Next moves to round 2', await cdp.eval(
      `document.getElementById('hud-round').textContent === '2/10'`,
    ));
    check('no page exceptions during play', cdp.exceptions.length === 0, `(${cdp.exceptions.join('; ')})`);
  } finally {
    chrome.kill('SIGKILL');
    server.kill('SIGKILL');
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

// Crash loudly on any failure in the driver itself.
main().catch((err) => {
  console.error(`e2e crashed: ${err.message}`);
  process.exit(1);
});
