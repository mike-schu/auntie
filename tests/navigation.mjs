// Auntie navigation tests: drive the app on the TV with real remote-control key presses and check each step.
//
// Paths tested, for every profile on the BBC account (Auntie's users are the BBC profiles):
//   1. select user > home page > pick a programme > play it > Back out
//   2. select user > home page > Search > type a programme > pick a result   (account holder only)
//
// Usage: node tests/navigation.mjs [--tv host:5555] [--user <profile name>] [--no-play]
// Needs adb on the PATH, network debugging on the TV, and a signed-in Auntie. The TV comes from --tv,
// AUNTIE_TV, or auntie.local. Failure screenshots go to tests/output/.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
/** AUNTIE_TV from the command line, the environment, or the project's auntie.local file. */
function localSetting(name) {
  try {
    const line = readFileSync(join(here, '..', 'auntie.local'), 'utf8').split('\n').find((l) => l.startsWith(name + '='));
    return line ? line.slice(name.length + 1).trim() : undefined;
  } catch { return undefined; }
}
const TV = option('--tv', process.env.AUNTIE_TV || localSetting('AUNTIE_TV'));
if (!TV) { console.error('Set AUNTIE_TV (or pass --tv host:port) to your TV\'s adb address.'); process.exit(2); }
const ONLY_USER = option('--user', null);
const PLAY = !args.includes('--no-play');
const PORT = 9333;
const OUTPUT = join(here, 'output');

let users = [];   // the BBC account's profiles, read from Auntie once it has started

// ---- TV plumbing ----

const adb = (...a) => execFileSync('adb', ['-s', TV, ...a], { encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function key(name, times = 1, gap = 650) {
  for (let i = 0; i < times; i++) { adb('shell', 'input', 'keyevent', 'KEYCODE_' + name); await sleep(gap); }
}

async function typeText(text) {
  adb('shell', 'input', 'text', text.replace(/ /g, '%s'));
  await sleep(800);
}

async function evaluate(expression) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = pages.find((p) => p.type === 'page');
      const ws = new WebSocket(page.webSocketDebuggerUrl);
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { ws.close(); reject(new Error('timeout')); }, 6000);
        ws.addEventListener('open', () => ws.send(JSON.stringify({
          id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true },
        })));
        ws.addEventListener('message', (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id !== 1) { return; }
          clearTimeout(timer); ws.close();
          if (msg.result.exceptionDetails) { reject(new Error(msg.result.exceptionDetails.exception?.description)); }
          else { resolve(msg.result.result.value); }
        });
        ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('websocket error')); });
      });
    } catch (error) {
      if (attempt === 4) { throw error; }
      await sleep(1000);   // page probably mid-navigation
    }
  }
}

async function waitFor(expression, timeout = 20000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { last = await evaluate(expression); if (last) { return last; } } catch (e) { last = e.message; }
    await sleep(700);
  }
  throw new Error(`timed out waiting for: ${expression} (last: ${JSON.stringify(last)})`);
}

/** What the focused element is, in a form the tests can check. */
const FOCUS = `(() => {
  const a = document.activeElement, r = a.getBoundingClientRect();
  return { tag: a.tagName, text: (a.innerText || a.value || a.getAttribute('aria-label') || '').trim().slice(0, 40), label: a.getAttribute('aria-label') || '',
    href: a.getAttribute('href') || '', inHeader: !!a.closest('#auntie-header'), inPanel: !!a.closest('.auntie-panel'),
    userButton: a.classList.contains('auntie-user-button'), inHero: !!a.closest('.hero-promo'), onStrip: a.matches('.content-rotator__entity'),
    banner: (document.querySelector('.hero-promo__card--active a[href]') || {}).pathname || '', onScreen: r.width > 0 && r.left >= -2 && r.right <= innerWidth + 2 && r.top >= -2 && r.bottom <= innerHeight + 2 };
})()`;
const focus = () => evaluate(FOCUS);
const path = () => evaluate('location.pathname');

const PROGRAMME = /^\/iplayer\/(episode|episodes|brand)\//;

// ---- Results ----

const results = [];
let currentFlow = '';

async function step(name, fn) {
  const label = `${currentFlow} › ${name}`;
  try {
    const detail = await fn();
    results.push({ label, ok: true });
    console.log(`  ✔ ${name}${detail ? '  (' + detail + ')' : ''}`);
  } catch (error) {
    mkdirSync(OUTPUT, { recursive: true });
    const file = join(OUTPUT, `${results.length + 1}-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`);
    try { writeFileSync(file, execFileSync('adb', ['-s', TV, 'exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 })); } catch { /* no screenshot */ }
    results.push({ label, ok: false, error: error.message, file });
    console.log(`  ✘ ${name}: ${error.message}\n    screenshot: ${file}`);
    throw error;
  }
}

async function flow(name, fn) {
  currentFlow = name;
  console.log(`\n${name}`);
  try { await fn(); } catch { /* recorded by step(); carry on with the next flow */ }
  await resetToHeader();
}

// ---- Building blocks: what a person does with the remote ----

async function resetToHeader() {
  try {
    if (await evaluate("document.documentElement.classList.contains('auntie-watch')")) { await key('BACK'); }
    await evaluate('window.auntieClosePanels && auntieClosePanels()');
  } catch { /* ignore */ }
}

/** Press Up until focus reaches Auntie's header. */
async function goToHeader() {
  for (let i = 0; i < 25; i++) {
    if ((await focus()).inHeader) { return; }
    await key('DPAD_UP', 1, 450);
  }
  throw new Error('Up never reached the Auntie header; focus is ' + JSON.stringify(await focus()));
}

/** In the header, press Right (or Left) until the focused tab matches. */
async function goToTab(test, label) {
  await goToHeader();
  await key('DPAD_LEFT', 10, 250);
  for (let i = 0; i < 12; i++) {
    const f = await focus();
    if (test(f)) { return f; }
    await key('DPAD_RIGHT', 1, 400);
  }
  throw new Error(`could not reach the ${label} tab; focus is ${JSON.stringify(await focus())}`);
}

async function selectUser(user) {
  await step(`open the user menu`, async () => {
    await goToTab((f) => f.userButton, 'user');
    await key('DPAD_CENTER');
    await waitFor("!!document.querySelector('#auntie-users.auntie-open')", 4000);
  });
  await step(`choose ${user.name}`, async () => {
    // Users sit in a 4-column grid; the first is focused when it opens.
    await key('DPAD_DOWN', Math.floor(user.index / 4));
    await key('DPAD_RIGHT', user.index % 4);
    const f = await focus();
    if (!f.inPanel || !f.text.includes(user.name)) { throw new Error('focus is on ' + JSON.stringify(f)); }
    await key('DPAD_CENTER');
    const startPath = '/iplayer';
    await waitFor(`(() => { const b = document.querySelector('#auntie-header .auntie-user-button');
      return b && b.innerText.includes(${JSON.stringify(user.name)}) && location.pathname.replace(/\\/$/, '') === ${JSON.stringify(startPath)}; })()`);
    return startPath;
  });
  await checkPageLooksRight('home page');
}

async function checkPageLooksRight(what) {
  await step(`${what} shows only Auntie's header`, async () => {
    const report = await waitFor(`(() => {
      const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
      const bbcBars = [...document.querySelectorAll('#orbit-header, nav.navigation, #root header, #root a')]
        .filter((el) => el.tagName !== 'A' || /^(TV Guide|Watchlist|A-Z|Sounds|Bitesize)$/.test(el.textContent.trim()))
        .filter(visible);
      const header = document.getElementById('auntie-header');
      return document.readyState === 'complete' && visible(header) ? { bbcBars: bbcBars.length, first: bbcBars[0] && bbcBars[0].outerHTML.slice(0, 80) } : null;
    })()`);
    if (report.bbcBars) { throw new Error(`${report.bbcBars} BBC bar element(s) still visible, e.g. ${report.first}`); }
  });
}

/** From the header, press Down until a programme tile has focus, then Right twice along its row. */
async function pickFromRows(what) {
  let picked, heroChecked = false, stripChecked = false;
  await step(`move down to the first row of ${what}`, async () => {
    for (let i = 0; i < 8; i++) {
      await key('DPAD_DOWN', 1, 700);
      const f = await focus();
      if (PROGRAMME.test(f.href) && !f.inHero) { if (!f.onScreen) { throw new Error('focused tile is off screen'); } return f.text; }
      if (f.onStrip && !stripChecked) { stripChecked = true; await checkHeroStrip(f); continue; }
      if (f.inHero && !f.onStrip && !heroChecked) { heroChecked = true; await checkHero(f); }
      if (f.tag === 'BODY') { throw new Error('focus was lost'); }
    }
    throw new Error('Down never reached a programme; focus is ' + JSON.stringify(await focus()));
  });
  await step('move right along the row', async () => {
    const before = await focus();
    await key('DPAD_RIGHT', 2, 800);
    const after = await focus();
    if (after.href === before.href) { throw new Error('focus did not move from ' + before.text); }
    if (!PROGRAMME.test(after.href)) { throw new Error('Right left the row: ' + JSON.stringify(after)); }
    if (!after.onScreen) { throw new Error(`"${after.text}" has focus but is off screen (row did not slide)`); }
    picked = after;
    return after.text;
  });
  await openProgramme(picked);
}

/** The big banner at the top of the home page: Right shows the next programme, Left goes back. */
async function checkHero(start) {
  await step('Right and Left change the banner programme', async () => {
    await key('DPAD_RIGHT', 1, 1000);
    const next = await focus();
    if (!next.inHero || !PROGRAMME.test(next.href) || next.href === start.href) { throw new Error('Right in the banner gave ' + JSON.stringify(next)); }
    await key('DPAD_LEFT', 1, 1000);
    const back = await focus();
    if (back.href !== start.href) { throw new Error('Left did not return to the first banner programme: ' + JSON.stringify(back)); }
  });
}

/** The strip of small tiles under the banner: Right moves along it and shows that programme in the banner. */
async function checkHeroStrip(start) {
  await step('the banner strip is selectable, and moving along it changes the banner', async () => {
    const [, item, count] = start.label.match(/item (\d+) of (\d+)/i) || [];
    const [there, back] = item && item === count ? ['DPAD_LEFT', 'DPAD_RIGHT'] : ['DPAD_RIGHT', 'DPAD_LEFT'];
    await key(there, 1, 1000);
    const next = await focus();
    if (!next.onStrip || next.text === start.text) { throw new Error(`${there} on the strip gave ` + JSON.stringify(next)); }
    if (!next.banner || next.banner === start.banner) { throw new Error('the banner did not change'); }
    await key(back, 1, 1000);
    return next.text.replace(/^You are on item \d+ of \d+\s*/i, '').slice(0, 25);
  });
}

async function openProgramme(picked) {
  await step(`open "${picked.text}"`, async () => {
    await key('DPAD_CENTER');
    const target = new URL(picked.href, 'https://www.bbc.co.uk').pathname;
    await waitFor(`location.pathname.startsWith(${JSON.stringify(target.replace(/\/$/, ''))})`);
    await sleep(2500);   // let any kids guard redirect happen
    const now = await path();
    if (!PROGRAMME.test(now)) { throw new Error('ended up on ' + now); }
    return now;
  });
  if (PLAY) { await playAndBackOut(); }
}

async function playAndBackOut() {
  await step('Play has focus on arrival, OK starts it', async () => {
    const watchingNow = () => evaluate("document.documentElement.classList.contains('auntie-watch')");
    const isPlay = (f) => !f.inHeader && (/^play\b/i.test(f.label) || /^(start watching|resume|continue watching|watch now)/i.test(f.text));
    const pressed = [];
    // A series page's "Start watching" may open the episode page first, which then needs OK on its Play.
    for (let round = 0; round < 2 && !(await watchingNow()); round++) {
      await sleep(2000);
      const f = await focus();
      if (!isPlay(f)) { throw new Error('Play did not have focus; focus is ' + JSON.stringify(f)); }
      pressed.push(f.label || f.text);
      const before = await path();
      await key('DPAD_CENTER', 1, 3000);
      if ((await path()) === before) { break; }
    }
    return pressed.join(' → ');
  });
  await step('programme plays full screen', async () => {
    await waitFor(`(() => {
      if (!document.documentElement.classList.contains('auntie-watch')) { return false; }
      const p = document.querySelector('.auntie-player'), r = p && p.getBoundingClientRect();
      return r && r.width >= innerWidth - 2 && r.height >= innerHeight - 2;
    })()`, 30000);
    await sleep(4000);
  });
  await step('Back leaves full screen, Back again returns', async () => {
    await key('BACK', 1, 1200);
    if (await evaluate("document.documentElement.classList.contains('auntie-watch')")) { throw new Error('still full screen after Back'); }
    const before = await path();
    await key('BACK', 1, 2500);
    const after = await path();
    if (after === before) { throw new Error('second Back did not go back from ' + before); }
    return after;
  });
}

async function searchAndPick(query) {
  await step('open Search', async () => {
    await goToTab((f) => f.inHeader && f.text === 'Search', 'Search');
    await key('DPAD_CENTER');
    await waitFor("location.pathname.startsWith('/iplayer/search')");
  });
  await checkPageLooksRight('search page');
  await step(`type "${query}"`, async () => {
    for (let i = 0; i < 6 && (await focus()).tag !== 'INPUT'; i++) { await key('DPAD_DOWN', 1, 600); }
    if ((await focus()).tag !== 'INPUT') { throw new Error('search box never got focus; focus is ' + JSON.stringify(await focus())); }
    await typeText(query);
    await key('ENTER', 1, 2500);
    await waitFor(`[...document.querySelectorAll('a[href]')].some((a) => /^\\/iplayer\\/(episode|episodes|brand)\\//.test(new URL(a.href).pathname) && a.getClientRects().length && !a.closest('#auntie-header'))`);
  });
  let result;
  await step('move down to the results', async () => {
    await key('BACK', 1, 800);   // hide the on-screen keyboard if it came up
    if (!/\/iplayer\/search/.test(await path())) { throw new Error('Back left the search page (keyboard was not showing)'); }
    for (let i = 0; i < 8; i++) {
      await key('DPAD_DOWN', 1, 600);
      const f = await focus();
      if (PROGRAMME.test(f.href)) { if (!f.onScreen) { throw new Error('result focused off screen'); } result = f; return f.text; }
    }
    throw new Error('Down never reached a result; focus is ' + JSON.stringify(await focus()));
  });
  await openProgramme(result);
}

// ---- Run ----

console.log(`Auntie navigation tests on ${TV}${PLAY ? '' : ' (no playback)'}`);
execFileSync('adb', ['connect', TV]);
adb('logcat', '-c');
adb('shell', 'am', 'start', '-S', '-n', 'net.schumo.auntie/.MainActivity');
await sleep(6000);
const pid = adb('shell', 'pidof', 'net.schumo.auntie');
adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
await waitFor("!!document.getElementById('auntie-header')", 30000);

await flow('Start-up', async () => {
  await step('the BBC cookie banner is answered without a key press', async () => {
    const answer = await waitFor(`(() => {
      const banner = document.getElementById('bbccookies-reject-button');
      const policy = (document.cookie.match(/(?:^|; )ckns_policy=([^;]*)/) || [])[1];
      return !(banner && banner.getClientRects().length) && policy ? policy : null;
    })()`, 10000);
    if (answer !== '000') { throw new Error('additional cookies were accepted: ckns_policy=' + answer); }
    return 'additional cookies rejected';
  });
  await step('Continue watching is handed to the TV\'s Play Next row', async () => {
    const expected = await waitFor(`(() => {
      const s = window.__IPLAYER_REDUX_STATE__;
      if (!s || !s.identity) { return null; }
      const w = s.identity.signedIn && (s.bundles || []).find((b) => b.id === 'watching');
      return { count: ((w && w.entities) || []).filter((e) => e.episode && !e.episode.live).length };
    })()`);
    for (let i = 0; i < 20; i++) {
      const line = adb('logcat', '-d', '-s', 'Auntie:I').split('\n').reverse().find((l) => l.includes('Play Next:'));
      if (line) {
        const [, added, updated] = line.match(/(\d+) added, (\d+) updated/).map(Number);
        if (added + updated !== Math.min(expected.count, 20)) { throw new Error(`expected ${expected.count} cards: ${line.trim()}`); }
        return line.split('Play Next: ')[1].trim();
      }
      await sleep(500);
    }
    throw new Error('Auntie never updated the Play Next row');
  });
});

users = (await waitFor("(() => { const p = JSON.parse(sessionStorage.getItem('auntie-bbc-profiles') || '[]'); return p.length ? p : null; })()"))
  .map((p, index) => ({ index, name: p.name, child: p.child }));
console.log('Profiles: ' + users.map((u) => u.name + (u.child ? ' (child)' : '')).join(', '));

for (const user of users.filter((u) => !ONLY_USER || u.name === ONLY_USER)) {
  await flow(`${user.name}: choose user > home > pick`, async () => {
    await selectUser(user);
    await pickFromRows('the home page');
  });
  if (!user.child) {
    await flow(`${user.name}: home > Search > pick`, async () => {
      await searchAndPick('gladiators');
    });
  }
}

try { await key('MEDIA_PAUSE'); } catch { /* nothing playing */ }
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
for (const f of failed) { console.log(`  ✘ ${f.label}: ${f.error}`); }
process.exit(failed.length ? 1 : 0);
