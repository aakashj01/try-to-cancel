// Page shell: landing, game wrapper, result, leaderboard, sharing, support.

import { Game } from './game.js';
import { h, fmt } from './dom.js';

const CFG = {
  creatorHandle: '', donate: [], sponsor: {}, newsletterUrl: '', merchUrl: '', analyticsToken: '',
  ...(window.TTC_CONFIG || {}),
};
const DONATE = (CFG.donate || []).filter((d) => d && d.url);
const HANDLE = String(CFG.creatorHandle || '').replace(/^@/, '').trim();

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const store = {
  get(k) { try { return localStorage.getItem(`ttc:${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`ttc:${k}`, v); } catch { /* private mode */ } },
};

const state = {
  token: null,
  game: null,
  run: null,
  boards: { today: undefined, all: undefined },
  scope: 'today',
  expanded: false,
  name: store.get('name') || '',
  challenge: null,
};

// ---------- API ----------

async function call(path, body, timeout = 5000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(path, body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal }
      : { signal: ctl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `Request failed (${res.status})`);
      err.code = data.error || 'http';
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- screens ----------

function show(id) {
  for (const s of ['home', 'play', 'result']) $(`#${s}`).hidden = s !== id;
  document.body.classList.toggle('playing', id === 'play');
  window.scrollTo(0, 0);
}

// ---------- leaderboard ----------

async function loadBoard(scope) {
  try {
    const data = await call(`/api/board?scope=${scope}`);
    state.boards[scope] = data.entries;
    if (data.stats) renderTally(data.stats);
  } catch {
    state.boards[scope] = null;
  }
  renderBoards();
}

function renderTally(stats) {
  const tally = $('#tally');
  if (!stats || !stats.attempts) { tally.textContent = 'Be one of the first to try.'; return; }
  const tried = stats.attempts === 1 ? ' person has tried to cancel. ' : ' people have tried to cancel. ';
  tally.replaceChildren(
    h('strong', {}, stats.attempts.toLocaleString()), tried,
    h('strong', {}, (stats.finishes || 0).toLocaleString()), ' made it out.');
}

function renderBoards() {
  const entries = state.boards[state.scope];
  for (const list of $$('.ledger')) {
    list.replaceChildren();
    const after = list.nextElementSibling?.classList.contains('ledger-more') ? list.nextElementSibling : null;
    after?.remove();
    if (entries === undefined) {
      list.append(h('li', { class: 'empty' }, 'Loading…'));
      continue;
    }
    if (entries === null) {
      list.append(h('li', { class: 'empty' }, 'The leaderboard is offline right now. Your best time is still saved on this device.'));
      continue;
    }
    if (!entries.length) {
      list.append(h('li', { class: 'empty' }, state.scope === 'today' ? 'Nobody has escaped today. Be the first.' : 'Nobody has escaped yet. Be the first.'));
      continue;
    }
    const me = state.name.toLowerCase();
    const shown = state.expanded ? entries : entries.slice(0, 10);
    shown.forEach((e, i) => list.append(h('li', { class: me && e.name.toLowerCase() === me ? 'me' : '' },
      h('span', { class: 'pos' }, i + 1),
      h('span', { class: 'who' }, e.name),
      h('span', { class: 't' }, fmt(e.ms), h('span', { class: 'clk' }, `${e.clicks} clicks`)))));
    if (entries.length > 10) {
      list.after(h('button', {
        type: 'button', class: 'linkish ledger-more', style: { marginTop: '12px', fontSize: '15px' },
        onclick: () => { state.expanded = !state.expanded; renderBoards(); },
      }, state.expanded ? 'Show top 10' : `Show top ${entries.length}`));
    }
  }
  for (const tab of $$('.tabs button')) tab.setAttribute('aria-selected', String(tab.dataset.scope === state.scope));
}

function mergeMine(scope, name, ms, clicks) {
  const list = state.boards[scope];
  if (!Array.isArray(list)) return;
  const key = name.toLowerCase();
  const existing = list.find((e) => e.name.toLowerCase() === key);
  if (existing && existing.ms <= ms) return;
  const next = list.filter((e) => e.name.toLowerCase() !== key);
  next.push({ name, ms, clicks });
  next.sort((a, b) => a.ms - b.ms);
  state.boards[scope] = next.slice(0, 50);
}

// ---------- support, sponsor, creator ----------

function supportContent(headingId) {
  const extras = [
    CFG.newsletterUrl && h('a', { href: CFG.newsletterUrl, target: '_blank', rel: 'noopener' }, 'Get my next game first'),
    CFG.merchUrl && h('a', { href: CFG.merchUrl, target: '_blank', rel: 'noopener' }, 'Get the "I cancelled" shirt'),
    HANDLE && h('a', { href: `https://x.com/${encodeURIComponent(HANDLE)}`, target: '_blank', rel: 'noopener' }, `Follow @${HANDLE}`),
  ].filter(Boolean);
  return [
    h('h2', { id: headingId }, 'Keep this game free'),
    h('p', {}, "No ads, no sign-up, nothing sold. If it made you laugh, chip in for the server bill. It's a one-time tip, not a subscription, so you'll never have to cancel it."),
    DONATE.length && h('div', { class: 'donate-row' }, DONATE.map((d, i) =>
      h('a', { class: `btn ${i === 0 ? 'btn-stamp' : 'btn-ink'}`, href: d.url, target: '_blank', rel: 'noopener' }, d.label))),
    extras.length && h('p', { class: 'extra-links' }, extras),
  ];
}

function setupSupport() {
  const any = DONATE.length || CFG.newsletterUrl || CFG.merchUrl || HANDLE;
  for (const b of $$('[data-open-support]')) {
    b.hidden = !DONATE.length;
    b.addEventListener('click', () => {
      $('#support-dialog-body').replaceChildren(...supportContent('support-title').filter(Boolean));
      $('#support-dialog').showModal();
    });
  }
  const card = $('#support-result');
  card.hidden = !any;
  if (any) card.replaceChildren(...supportContent('support-card-title').filter(Boolean));

  for (const el of $$('[data-creator]')) {
    if (!HANDLE) continue;
    el.hidden = false;
    el.replaceChildren('Made by ', h('a', { href: `https://x.com/${encodeURIComponent(HANDLE)}`, target: '_blank', rel: 'noopener' }, `@${HANDLE}`));
  }

  const sp = CFG.sponsor || {};
  for (const slot of $$('.sponsor')) {
    if (sp.name && sp.url) {
      slot.hidden = false;
      slot.replaceChildren('Sponsored by ', h('a', { href: sp.url, target: '_blank', rel: 'noopener sponsored' }, sp.name), sp.line ? `. ${sp.line}` : '');
    } else if (sp.contactEmail) {
      slot.hidden = false;
      slot.replaceChildren('Want your brand in front of everyone trying to cancel? ',
        h('a', { href: `mailto:${sp.contactEmail}?subject=${encodeURIComponent('Sponsoring Try to Cancel')}` }, 'Sponsor this game'), '.');
    }
  }

  if (CFG.analyticsToken) {
    document.head.append(h('script', {
      defer: true, src: 'https://static.cloudflareinsights.com/beacon.min.js',
      'data-cf-beacon': JSON.stringify({ token: CFG.analyticsToken }),
    }));
  }
}

// ---------- challenge links ----------

function readChallenge() {
  const p = new URLSearchParams(location.search);
  const ms = Number(p.get('c'));
  if (!Number.isFinite(ms) || ms < 1000 || ms > 3_600_000) return null;
  const name = (p.get('n') || '').replace(/[^\p{L}\p{N} _.\-@']/gu, '').slice(0, 20).trim();
  return { ms, name };
}

function shareUrl(ms) {
  const u = new URL('/', location.origin);
  if (ms) u.searchParams.set('c', String(Math.round(ms)));
  if (ms && state.name) u.searchParams.set('n', state.name);
  return u.toString();
}

// ---------- game ----------

let clockRaf = 0;
function startClock(game) {
  const el = $('#hud-time');
  const tick = () => {
    if (game.done) return;
    el.textContent = fmt(performance.now() - game.startedAt);
    clockRaf = requestAnimationFrame(tick);
  };
  tick();
}

async function startGame() {
  const btns = [$('#start'), $('#again')];
  btns.forEach((b) => { b.disabled = true; });
  $('#start').textContent = 'Loading…';
  state.token = null;
  try {
    state.token = (await call('/api/start', {}, 3000)).token;
  } catch {
    state.token = null; // offline: still playable, just no leaderboard
  }
  btns.forEach((b) => { b.disabled = false; });
  $('#start').textContent = 'Try to cancel';

  show('play');
  $('#hud-clicks').textContent = '0 clicks';
  const game = new Game($('#device'), {
    onStep: (n, total) => { $('#hud-step').textContent = `Step ${n} of ${total}`; },
    onClick: (n) => { $('#hud-clicks').textContent = `${n} click${n === 1 ? '' : 's'}`; },
    onFinish: (stats) => finished(stats),
  });
  state.game = game;
  game.start();
  startClock(game);
}

async function finished(stats) {
  cancelAnimationFrame(clockRaf);
  $('#hud-time').textContent = fmt(stats.clientMs);
  const shownAt = performance.now();
  let server = null;
  let error = null;
  if (state.token) {
    try { server = await call('/api/finish', { token: state.token, clicks: stats.clicks }); } catch (e) { error = e; }
  }
  const wait = 1600 - (performance.now() - shownAt);
  if (wait > 0) await sleep(wait);

  const ms = server ? server.ms : stats.clientMs;
  const prevBest = Number(store.get('pb')) || null;
  if (!prevBest || ms < prevBest) store.set('pb', String(Math.round(ms)));
  state.run = {
    gaveUp: false, ms, clicks: stats.clicks, traps: stats.traps, declined: stats.declined,
    fasterThan: server ? server.fasterThan : null,
    result: server ? server.result : null,
    error, prevBest,
  };
  showResult();
}

function giveUp() {
  const dlg = $('#quit-dialog');
  dlg.returnValue = '';
  dlg.showModal();
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'quit' || !state.game || state.game.done) return;
    const stats = state.game.stop();
    cancelAnimationFrame(clockRaf);
    state.run = { gaveUp: true, ms: stats.clientMs, clicks: stats.clicks, traps: stats.traps, declined: stats.declined, step: stats.step };
    showResult();
  }, { once: true });
}

// ---------- result ----------

const RANKS = [
  [45_000, 'Dark Pattern Destroyer'],
  [75_000, 'Professional Quitter'],
  [120_000, 'Escaped With Minor Injuries'],
  [180_000, 'Retention Survivor'],
  [300_000, 'Valued Long-Term Member'],
  [Infinity, 'Forevr+ Lifetime Member'],
];
const rankFor = (run) => (run.gaveUp ? 'Still subscribed' : RANKS.find(([max]) => run.ms < max)[1]);

function receiptRows(run) {
  return run.gaveUp
    ? [['Time wasted', fmt(run.ms), true], ['Clicks', run.clicks], ['Gave up at', `step ${run.step}`], ['Traps fallen for', run.traps], ['Time to sign up', '1 click']]
    : [['Time to cancel', fmt(run.ms), true], ['Clicks', run.clicks], ['Offers declined', run.declined], ['Traps fallen for', run.traps], ['Time to sign up', '1 click']];
}

function receiptNote(run) {
  if (run.gaveUp) return `Next charge: ${PRICE_TEXT} tomorrow`;
  if (typeof run.fasterThan !== 'number') return 'One of the first people ever to get out';
  const pct = Math.round(run.fasterThan * 100);
  if (pct <= 0) return 'Slower than everyone else who got out';
  if (pct >= 100) return 'Faster than everyone who got out';
  return `Faster than ${pct}% of people who got out`;
}
const PRICE_TEXT = '$17.99';

function shareText(run) {
  return run.gaveUp
    ? `I tried to cancel a subscription for ${fmt(run.ms)} and gave up. It's still charging me $17.99 a month. 🫠\n\nThink you can actually get out?`
    : `It took me ${fmt(run.ms)} and ${run.clicks} clicks to cancel a subscription. Signing up took one. 🫠\n\nThink you can do it faster?`;
}

function updateShareLinks() {
  const run = state.run;
  const url = shareUrl(run.gaveUp ? null : run.ms);
  const q = new URLSearchParams({ text: shareText(run), url });
  if (HANDLE) q.set('via', HANDLE);
  $('#share-x').href = `https://x.com/intent/tweet?${q}`;
}

function showResult() {
  const run = state.run;
  const receipt = $('#receipt');
  const stamp = h('div', { class: `stamp${run.gaveUp ? ' gave-up' : ''}`, 'aria-hidden': 'true' }, run.gaveUp ? 'STILL ACTIVE' : 'CANCELLED');
  receipt.replaceChildren(
    h('h2', {}, 'Forevr+ Inc.'),
    h('p', { class: 'sub' }, run.gaveUp ? 'Membership status report' : 'Cancellation receipt'),
    h('dl', {}, receiptRows(run).map(([k, v, big]) => h('div', { class: `row${big ? ' big' : ''}` }, h('dt', {}, k), h('dd', {}, v)))),
    h('p', { class: 'rank' }, `Rank: ${rankFor(run)}`),
    h('p', { class: 'note' }, receiptNote(run)),
    stamp,
  );
  receipt.setAttribute('aria-label', `${run.gaveUp ? 'Gave up' : 'Cancelled'} in ${fmt(run.ms)} with ${run.clicks} clicks. Rank: ${rankFor(run)}.`);

  // verdict line
  const bits = [];
  const ch = state.challenge;
  if (ch && !run.gaveUp) {
    const who = ch.name || 'Your friend';
    const diff = Math.abs(ch.ms - run.ms);
    bits.push(run.ms < ch.ms ? `You beat ${who} by ${fmt(diff)}.` : `${who} was ${fmt(diff)} faster. Rematch?`);
  }
  if (!run.gaveUp && run.prevBest && run.ms < run.prevBest) bits.push(`New personal best, ${fmt(run.prevBest - run.ms)} faster than before.`);
  if (!run.gaveUp && !run.result) {
    bits.push(run.error?.code === 'too_fast'
      ? "That was faster than the server allows, so it can't go on the leaderboard."
      : 'The leaderboard is offline right now, so this time is only saved on this device.');
  }
  if (run.gaveUp) bits.push('Forevr+ thanks you for your continued support.');
  $('#verdict').textContent = bits.join(' ');

  // name claim
  const claim = $('#claim');
  claim.hidden = run.gaveUp || !run.result;
  $('#claim-name').value = state.name;
  $('#claim-msg').textContent = '';
  $('#claim-msg').className = 'claim-msg';
  $('.claim-row', claim).hidden = false;

  updateShareLinks();
  show('result');
  state.expanded = false;
  renderBoards();
  loadBoard(state.scope);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) { stamp.classList.add('slam'); receipt.classList.add('shake'); }
}

async function claimTime(e) {
  e.preventDefault();
  const run = state.run;
  const input = $('#claim-name');
  const msg = $('#claim-msg');
  const btn = $('#claim button[type=submit]');
  msg.className = 'claim-msg';
  msg.textContent = 'Adding your time…';
  btn.disabled = true;
  try {
    const res = await call('/api/submit', { result: run.result, name: input.value });
    state.name = res.name;
    store.set('name', res.name);
    const parts = [];
    if (res.rank.today) parts.push(`#${res.rank.today} today`);
    if (res.rank.all) parts.push(`#${res.rank.all} all time`);
    let text = parts.length ? `You're ${parts.join(' and ')}.` : "You're on the board.";
    if (res.best.today < res.ms) text += ` Your faster time from earlier today (${fmt(res.best.today)}) still counts.`;
    msg.textContent = text;
    $('.claim-row').hidden = true;
    mergeMine('today', res.name, res.best.today, run.clicks);
    mergeMine('all', res.name, res.best.all, run.clicks);
    run.result = null;
    renderBoards();
    updateShareLinks();
  } catch (err) {
    msg.className = 'claim-msg err';
    msg.textContent = err.message || 'Could not add your time. Try again.';
  } finally {
    btn.disabled = false;
  }
}

// ---------- receipt image ----------

async function drawReceipt(run) {
  await Promise.all([
    document.fonts.load('700 40px "Courier Prime"'),
    document.fonts.load('400 40px "Courier Prime"'),
    document.fonts.load('900 80px Archivo'),
  ]).catch(() => {});
  const W = 1080; const H = 1350;
  const cv = h('canvas', { width: W, height: H });
  const g = cv.getContext('2d');
  const INK = '#1A2366'; const RED = '#D62839';

  g.fillStyle = '#F7E58F';
  g.fillRect(0, 0, W, H);

  // paper with torn bottom edge
  const x0 = 150; const x1 = W - 150; const y0 = 110; const y1 = 1060;
  g.save();
  g.shadowColor = 'rgba(26,35,102,0.18)'; g.shadowOffsetY = 6; g.shadowBlur = 0;
  g.fillStyle = '#FFFFFF';
  g.beginPath();
  g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1);
  for (let x = x1, up = true; x > x0; x -= 20, up = !up) g.lineTo(x - 20, up ? y1 + 18 : y1);
  g.lineTo(x0, y0); g.closePath(); g.fill();
  g.restore();

  const mono = (w, s) => `${w} ${s}px "Courier Prime", "Courier New", monospace`;
  g.fillStyle = '#22263A'; g.textAlign = 'center';
  g.font = mono(700, 46); g.fillText('Forevr+ Inc.', W / 2, y0 + 90);
  g.font = mono(400, 32); g.fillStyle = '#5B6078';
  g.fillText(run.gaveUp ? 'Membership status report' : 'Cancellation receipt', W / 2, y0 + 136);

  const dash = (y) => { g.save(); g.strokeStyle = '#9A9EB3'; g.lineWidth = 3; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(x0 + 50, y); g.lineTo(x1 - 50, y); g.stroke(); g.restore(); };
  dash(y0 + 180);
  let y = y0 + 270;
  for (const [k, v, big] of receiptRows(run)) {
    g.textAlign = 'left'; g.fillStyle = '#22263A'; g.font = mono(400, 34); g.fillText(k, x0 + 50, y);
    g.textAlign = 'right'; g.font = mono(700, big ? 76 : 36); g.fillText(String(v), x1 - 50, y + (big ? 6 : 0));
    y += big ? 100 : 66;
  }
  dash(y - 20);
  g.textAlign = 'center'; g.fillStyle = '#22263A';
  g.font = mono(700, 38); g.fillText(`Rank: ${rankFor(run)}`, W / 2, y + 50);
  g.font = mono(400, 28); g.fillStyle = '#5B6078'; g.fillText(receiptNote(run), W / 2, y + 96);

  // barcode, seeded by the time so the same run draws the same code
  let seed = Math.round(run.ms) % 2147483647 || 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = '#22263A';
  for (let bx = x0 + 130; bx < x1 - 130;) {
    const w = 2 + Math.floor(rnd() * 4) * 2;
    if (rnd() > 0.35) g.fillRect(bx, y + 140, w, 76);
    bx += w + 2 + Math.floor(rnd() * 3) * 2;
  }
  g.font = mono(400, 22); g.fillStyle = '#5B6078';
  g.fillText(`REF TTC-${String(Math.round(run.ms)).padStart(7, '0')}  NO REFUNDS`, W / 2, y + 252);

  // stamp, drawn on its own canvas so it can be speckled like real ink
  const SW = 960; const SH = 460;
  const st = h('canvas', { width: SW, height: SH });
  const s = st.getContext('2d');
  const word = run.gaveUp ? 'STILL ACTIVE' : 'CANCELLED';
  const color = run.gaveUp ? INK : RED;
  s.translate(SW / 2, SH / 2);
  s.rotate((-11 * Math.PI) / 180);
  s.font = `900 ${run.gaveUp ? 92 : 118}px Archivo, Arial, sans-serif`;
  const tw = s.measureText(word).width;
  s.strokeStyle = color; s.fillStyle = color; s.lineWidth = 12;
  s.beginPath(); s.roundRect(-tw / 2 - 34, -82, tw + 68, 150, 18); s.stroke();
  s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillText(word, 0, -4);
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1400; i++) {
    s.beginPath();
    s.arc(Math.random() * SW, Math.random() * SH, Math.random() * 2.8, 0, Math.PI * 2);
    s.fillStyle = `rgba(0,0,0,${0.3 + Math.random() * 0.6})`;
    s.fill();
  }
  g.save();
  g.globalAlpha = 0.88;
  g.globalCompositeOperation = 'multiply';
  g.drawImage(st, W / 2 - SW / 2, 560 - SH / 2);
  g.restore();

  g.textAlign = 'center'; g.fillStyle = INK; g.textBaseline = 'alphabetic';
  g.font = '800 44px Archivo, Arial, sans-serif';
  g.fillText('Signing up took one click.', W / 2, 1190);
  g.font = mono(700, 34);
  g.fillText(`Try to cancel: ${location.host}`, W / 2, 1252);

  return cv;
}

async function saveImage() {
  const btn = $('#share-img');
  const run = state.run;
  btn.disabled = true;
  try {
    const cv = await drawReceipt(run);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const file = new File([blob], 'try-to-cancel-receipt.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ files: [file], text: `${shareText(run)} ${shareUrl(run.gaveUp ? null : run.ms)}` }).catch(() => {});
    } else {
      const a = h('a', { href: URL.createObjectURL(blob), download: file.name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  } finally {
    btn.disabled = false;
  }
}

async function copyLink() {
  const btn = $('#copy-link');
  const run = state.run;
  const text = `${shareText(run)} ${shareUrl(run.gaveUp ? null : run.ms)}`;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch {
    btn.textContent = 'Copy failed';
  }
  setTimeout(() => { btn.textContent = 'Copy link'; }, 1800);
}

// ---------- boot ----------

function boot() {
  state.challenge = readChallenge();
  if (state.challenge) {
    const { ms, name } = state.challenge;
    const el = $('#challenge');
    el.hidden = false;
    el.textContent = `${name || 'Someone'} cancelled in ${fmt(ms)}. Think you can beat that?`;
  }

  setupSupport();
  $('#start').addEventListener('click', startGame);
  $('#again').addEventListener('click', startGame);
  $('#give-up').addEventListener('click', giveUp);
  $('#claim').addEventListener('submit', claimTime);
  $('#share-img').addEventListener('click', saveImage);
  $('#copy-link').addEventListener('click', copyLink);
  for (const tab of $$('.tabs button')) {
    tab.addEventListener('click', () => {
      state.scope = tab.dataset.scope;
      state.expanded = false;
      renderBoards();
      if (state.boards[state.scope] === undefined || state.boards[state.scope] === null) loadBoard(state.scope);
    });
  }
  renderBoards();
  loadBoard('today');
}

boot();
