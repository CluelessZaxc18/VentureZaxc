/**
 * Headless ground-contact check (`npm run build` output, served with
 * `npm run preview`).
 *
 * Boots the game in headless Chrome with `?ground`, then asserts at phone and
 * desktop aspects, on first load and after a resize, that:
 *   - the room's painted ground row lands on `rooms.groundY` (within 1 px),
 *   - the player's lowest opaque pixel is `groundY + 6` (the foot sink),
 *   - every live enemy's ground contact is on `groundY` (hover is its own offset),
 *   - at 16:9 the background is still centred at world y 270, i.e. that the
 *     desktop framing did not move.
 *
 * Usage: node tools/check-ground.mjs [--url=http://127.0.0.1:4173/]
 * CHROME env var overrides the browser path. Exit code 1 on any failure.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const URL_ARG = process.argv.find((a) => a.startsWith('--url='))?.slice(6) ?? 'http://127.0.0.1:4173/';
const CHROME =
  process.env.CHROME ??
  ['C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(
    (p) => fs.existsSync(p),
  );
const PORT = Number(process.env.CDP_PORT ?? 9333);
const PROFILE = `${process.cwd().replace(/\\/g, '/')}/build/chrome-ground-profile`;
const TOL = 1;

if (!CHROME) {
  console.error('check-ground: no Chrome found; set CHROME=<path to chrome.exe>');
  process.exit(1);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
fs.rmSync(PROFILE, { recursive: true, force: true });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${PROFILE}`,
    '--window-size=1280,720',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const page = list.find((t) => t.type === 'page');
    if (page) wsUrl = page.webSocketDebuggerUrl;
  } catch {
    /* not up yet */
  }
  if (!wsUrl) await wait(250);
}
if (!wsUrl) {
  console.error('check-ground: no debugger target');
  chrome.kill();
  process.exit(1);
}

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));

let id = 0;
const pending = new Map();
const problems = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
    return;
  }
  if (m.method === 'Runtime.exceptionThrown') {
    problems.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  }
});
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const evalJS = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
const until = async (expression, tries = 240, gap = 500) => {
  for (let i = 0; i < tries; i++) {
    try {
      if (await evalJS(expression)) return true;
    } catch {
      /* page still booting */
    }
    await wait(gap);
  }
  return false;
};

await send('Runtime.enable');
await send('Page.enable');
// Boot at 16:9 (cheap) and only switch to the phone metrics before the Game
// scene exists, so the first case really is a phone first load.
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: URL_ARG + (URL_ARG.includes('?') ? '&' : '?') + 'ground' });

if (!(await until(`!!window.__vz && __vz.game.scene.isActive('WeaponSelect')`, 360, 500))) {
  console.error('check-ground: weapon select never appeared');
  ws.close();
  chrome.kill();
  process.exit(1);
}
await send('Emulation.setDeviceMetricsOverride', { width: 2340, height: 1080, deviceScaleFactor: 1, mobile: true });
await wait(400);
await evalJS(
  `document.querySelector('.ws-slot').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,pointerType:'touch'}))`,
);
if (!(await until(`(()=>{const s=__vz.game.scene.getScene('Game');return !!(s&&s.player&&s.rooms);})()`, 240, 250))) {
  console.error('check-ground: game scene never started');
  ws.close();
  chrome.kill();
  process.exit(1);
}

const SNAPSHOT = `(()=>{
  const s = __vz.game.scene.getScene('Game');
  const feet = s.enemies ? s.enemies.enemies
    .filter((e) => !e.done && !e.isRetiring)
    .map((e) => ({ id: e.id, feetY: e.feetY, footY: e.footY, marks: s.enemies.feetMarks().length })) : [];
  return {
    css: [window.innerWidth, window.innerHeight],
    zoom: s.cameras.main.zoom,
    view: { left: s.view.left, width: s.view.width, height: s.view.height },
    groundY: s.rooms.groundY,
    painted: s.rooms.paintedGroundY,
    bgY: s.rooms.bg ? s.rooms.bg.y : null,
    overlay: s.groundOverlay === true,
    player: { y: s.player.y, footY: s.player.footY, onGround: s.player.onGround },
    enemies: feet,
    enemyCount: feet.length,
  };
})()`;

const cases = [
  { name: 'phone 2340x1080', width: 2340, height: 1080, mobile: true },
  { name: 'phone 844x390', width: 844, height: 390, mobile: true },
  { name: 'desktop 1280x720', width: 1280, height: 720, mobile: false },
  { name: 'back to phone 2340x1080', width: 2340, height: 1080, mobile: true },
];

const failures = [];
const rows = [];
for (const c of cases) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: c.width,
    height: c.height,
    deviceScaleFactor: 1,
    mobile: c.mobile,
  });
  await wait(900);
  const snap = await evalJS(SNAPSHOT);
  const paintedDelta = snap.painted - snap.groundY;
  const feetDelta = snap.player.footY - (snap.groundY + 6);
  const enemyDeltas = (snap.enemies ?? []).map((e) => e.feetY - snap.groundY);
  const row = { case: c.name, css: snap.css, zoom: +snap.zoom.toFixed(4), groundY: snap.groundY, painted: +snap.painted.toFixed(2), bgY: snap.bgY, paintedDelta: +paintedDelta.toFixed(2), playerFeetDelta: +feetDelta.toFixed(2), enemyCount: snap.enemyCount, enemyFeetDelta: enemyDeltas.length ? +Math.max(...enemyDeltas.map(Math.abs)).toFixed(2) : null };
  rows.push(row);
  if (Math.abs(paintedDelta) > TOL) failures.push(`${c.name}: painted ground is ${paintedDelta.toFixed(2)} px off groundY`);
  if (Math.abs(feetDelta) > TOL) failures.push(`${c.name}: player feet are ${feetDelta.toFixed(2)} px off groundY+6`);
  if (snap.player.onGround === false) failures.push(`${c.name}: player is not on the ground`);
  if (!snap.overlay) failures.push(`${c.name}: ?ground overlay flag did not turn on`);
  for (const e of snap.enemies ?? []) {
    if (Math.abs(e.feetY - snap.groundY) > TOL) failures.push(`${c.name}: ${e.id} stands ${(e.feetY - snap.groundY).toFixed(2)} px off groundY`);
  }
  if (c.name === 'desktop 1280x720' && snap.bgY !== 270) {
    failures.push(`desktop 1280x720: background centre moved to ${snap.bgY} (was 270)`);
  }
}

console.log(JSON.stringify({ rows, problems, failures }, null, 2));
ws.close();
chrome.kill();
if (failures.length || problems.length) {
  console.error(`check-ground: FAIL (${failures.length} ground, ${problems.length} page problems)`);
  process.exit(1);
}
console.log('check-ground: OK');
