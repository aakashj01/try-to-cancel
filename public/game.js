// The game: cancel a Forevr+ membership.
// Each stage is one well-known cancellation dark pattern, played for laughs.
// Mistakes never end the run; they cost real seconds on a "processing" screen.

import { h, shuffle, pick, replay } from './dom.js';

const PRICE = '$17.99';

// The step counter lies, like every progress bar on a cancellation flow.
const SHOWN_TOTAL = [3, 3, 3, 5, 5, 7, 7, 9, 9];

export class Game {
  constructor(device, hooks = {}) {
    this.device = device;
    this.hooks = hooks;
    this.stats = { clicks: 0, traps: 0, declined: 0 };
    this.timers = new Set();
    this.ac = new AbortController();
    this.epoch = 0;
    this.done = false;
  }

  start() {
    this.device.replaceChildren();
    this.screen = h('div', { class: 'fv-screen' });
    this.layer = h('div', { class: 'fv-layer' });
    this.root = h('div', { class: 'fv' }, this.screen, this.layer);
    this.device.append(this.root);
    this.root.addEventListener('pointerdown', () => {
      if (this.done) return;
      this.stats.clicks += 1;
      this.hooks.onClick?.(this.stats.clicks);
    }, true);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.startedAt = performance.now();
    this.go(0);
  }

  get step() { return this.i + 1; }

  go(i) {
    this.cleanup();
    this.i = i;
    this.screen.className = 'fv-screen';
    this.screen.replaceChildren();
    this.screen.scrollTop = 0;
    this.layer.replaceChildren();
    this.hooks.onStep?.(i + 1, SHOWN_TOTAL[i]);
    STAGES[i](this);
  }

  next() {
    if (this.done) return;
    if (this.i + 1 < STAGES.length) this.go(this.i + 1);
    else this.finish();
  }

  restart() { this.go(this.i); }

  cleanup() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    this.ac.abort();
    this.ac = new AbortController();
    this.epoch += 1;
  }

  /** Returns a function that says whether the current stage is still on screen. */
  alive() {
    const e = this.epoch;
    return () => e === this.epoch && !this.done;
  }

  later(fn, ms) {
    const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms);
    this.timers.add(id);
    return id;
  }

  wait(ms) { return new Promise((resolve) => this.later(resolve, ms)); }

  on(target, type, fn, opts = {}) {
    target.addEventListener(type, fn, { ...opts, signal: this.ac.signal });
  }

  toast(text, ms = 2400) {
    this.layer.querySelector('.fv-toast')?.remove();
    const t = h('div', { class: 'fv-toast', role: 'status' }, text);
    this.layer.append(t);
    setTimeout(() => t.remove(), ms);
  }

  /** Show a modal inside the app. Returns a close function. */
  modal(content, { mid = false, x = false } = {}) {
    const close = () => scrim.remove();
    const box = h('div', { class: 'fv-modal', role: 'dialog', 'aria-modal': 'true' },
      x && h('button', { class: 'fv-x', 'aria-label': 'Close', onclick: close }, '×'),
      content);
    const scrim = h('div', { class: `fv-scrim${mid ? ' mid' : ''}` }, box);
    if (x) scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
    this.layer.append(scrim);
    box.querySelector('button:not(.fv-x), input, select')?.focus({ preventScroll: true });
    return close;
  }

  /** A trap: blocks the app for `seconds` of real time. */
  async penalty({ emoji = '💜', title, text, seconds = 5 }) {
    this.stats.traps += 1;
    this.hooks.onTrap?.(this.stats.traps);
    navigator.vibrate?.(120);
    const bar = h('i');
    const secs = h('p', { class: 'secs' });
    const el = h('div', { class: 'fv-penalty', role: 'alert' },
      h('div', { class: 'emoji' }, emoji), h('h2', {}, title), h('p', {}, text),
      h('div', { class: 'bar' }, bar), secs);
    this.layer.append(el);
    const total = seconds * 1000;
    for (let left = total; left > 0; left -= 100) {
      bar.style.width = `${((total - left) / total) * 100}%`;
      secs.textContent = `Please wait ${Math.ceil(left / 1000)}s`;
      await this.wait(100);
    }
    el.remove();
  }

  finish() {
    if (this.done) return;
    const ms = performance.now() - this.startedAt;
    this.cleanup();
    this.done = true;
    this.layer.replaceChildren();
    this.screen.className = 'fv-screen center';
    this.screen.replaceChildren(h('div', { class: 'fv-done' },
      h('div', { class: 'emoji' }, '😢'),
      h('h1', {}, 'Your membership has been cancelled'),
      h('p', {}, 'We emailed you a confirmation. We also signed you up for our newsletter, so we can stay in touch. 💜')));
    this.hooks.onFinish?.({ ...this.stats, clientMs: ms });
  }

  stop() {
    const ms = performance.now() - this.startedAt;
    this.cleanup();
    this.done = true;
    return { ...this.stats, clientMs: ms, step: this.step };
  }
}

// ---------------------------------------------------------------------------
// Stage 1: find the way out
// ---------------------------------------------------------------------------

const EXIT = Symbol('exit');
const HELP = Symbol('help');

const FOOTER = [
  ['About us', 'We are a family. A family that bills monthly.'],
  ['Careers', 'Now hiring Retention Specialists. Must not take no for an answer.'],
  ['Press', 'Forevr+ was voted "Hardest app to leave" three years running.'],
  ['Cancelled (our podcast)', '🎧 Season 4 of Cancelled is out now. Not what you were looking for, was it?'],
  ['Cancellation policy', "Our cancellation policy is 340 pages long. Summary: please don't."],
  ['Cancel culture, explained', 'This is a 9,000-word article. Not a button.'],
  ['Gift cards', 'Give the gift that keeps on billing 🎁'],
  ['Investors', 'Our investors love our retention numbers. Can you tell?'],
  ['Help center', HELP],
  ['Terms of use', 'By reading this, you agreed to 12 more months.'],
  ['Privacy', 'We respect your privacy. We also sell it, but respectfully.'],
  ['Cookie preferences', "All cookies accepted. You're welcome 🍪"],
  ['Accessibility', "We're committed to making every button easy to find. Almost every button."],
  ['Ad choices', 'You chose ads. Great choice.'],
  ['Contact us', 'Our phone line is open Tuesdays from 3:00 to 3:05 am.'],
  ['Legal notices', 'Notice: you are still subscribed.'],
  ['Corporate info', 'Forevr+ Holdings, a subsidiary of Forevr+ Holdings.'],
  ['Manage membership', EXIT],
];

const SHOWS = [
  ['💍', 'Couples Therapy: The Musical', 'linear-gradient(160deg,#FF8A65,#D81B60)'],
  ['🧁', 'Ice Road Bakers', 'linear-gradient(160deg,#4FC3F7,#3949AB)'],
  ['😴', 'Dr. Snooze, M.D.', 'linear-gradient(160deg,#9575CD,#311B92)'],
  ['🐐', 'Real Goats of Ohio', 'linear-gradient(160deg,#AED581,#2E7D32)'],
  ['🧾', 'Space Accountants', 'linear-gradient(160deg,#FFD54F,#EF6C00)'],
];

function help(c) {
  c.modal(h('div', {},
    h('h2', {}, 'Help center'),
    h('input', { class: 'fv-field', value: 'cancel', readOnly: true, 'aria-label': 'Search help' }),
    h('p', { style: { marginTop: '14px' } }, '0 results for "cancel".'),
    h('p', { style: { marginTop: '10px' } }, 'Popular articles: How to upgrade. How to upgrade faster. How to upgrade your whole family.'),
    h('p', { style: { marginTop: '16px', fontSize: '13px' } }, "Psst. Try the very bottom of the home page. You didn't hear it from me. 🤫"),
  ), { x: true });
}

function plans(c) {
  const close = c.modal(h('div', {},
    h('h2', {}, 'Change plan'),
    h('p', {}, 'Pick your next adventure. Every option is an upgrade!'),
    [['Ultra', '$34.99'], ['Ultra Max', '$49.99'], ['Family Forever', '$89.99']].map(([name, price]) =>
      h('button', {
        class: 'fv-choice',
        onclick: async () => {
          close();
          await c.penalty({ emoji: '💎', title: `You're on ${name} now!`, text: `That's ${price} a month. Putting your old plan back…`, seconds: 5 });
        },
      }, h('span', { class: 'dot' }), `${name}, ${price}/month`)),
  ), { x: true });
}

function settings(c) {
  const close = c.modal(h('div', {},
    h('h2', {}, 'Settings'),
    h('ul', { class: 'fv-list' }, [
      ['👤  Profile', () => c.toast("Your profile is perfect. Don't change a thing.")],
      ['🔔  Notifications', () => c.toast('Notifications set to: Always.')],
      ['💎  Change plan', () => { close(); plans(c); }],
      ['💳  Payment methods', () => c.toast('Card ending in 4242 is saved. Forever.')],
      ['🔒  Privacy', () => c.toast('Your data is safe with us and our 312 partners.')],
      ['❓  Help center', () => { close(); help(c); }],
    ].map(([label, fn]) => h('li', {}, h('button', { onclick: fn }, label)))),
  ), { x: true });
}

function sHome(c) {
  c.screen.append(
    h('header', { class: 'fv-top' },
      h('span', { class: 'fv-logo' }, 'forevr+'),
      h('div', { class: 'fv-top-actions' },
        h('button', { class: 'fv-icon', 'aria-label': 'Notifications', onclick: () => c.toast('You have 14 new recommendations 🍿') }, '🔔'),
        h('button', { class: 'fv-icon', 'aria-label': 'Settings', onclick: () => settings(c) }, '⚙️'))),
    h('section', { class: 'fv-hello' },
      h('h1', {}, 'Welcome back, valued member 💜'),
      h('p', {}, `Premium plan, ${PRICE}/month. Renews tomorrow. And the day after that. And the day after that.`)),
    h('div', { class: 'fv-card grad' },
      h('h2', {}, 'Go Ultra ✨'),
      h('p', {}, "4K, nine screens, and a butler who asks if you're still watching."),
      h('button', {
        class: 'fv-btn white',
        onclick: () => c.penalty({ emoji: '🎉', title: 'Welcome to Ultra!', text: 'Your card was charged $34.99. Putting you back on Premium…', seconds: 5 }),
      }, 'Upgrade for $34.99')),
    h('h3', { class: 'fv-section-title' }, 'Continue watching'),
    h('div', { class: 'fv-row' }, SHOWS.map(([emoji, title, bg]) =>
      h('button', { class: 'fv-tile', style: { background: bg }, onclick: () => c.toast("Not now. You're busy leaving.") },
        h('span', { 'aria-hidden': 'true' }, emoji), title))),
    h('div', { class: 'fv-card' },
      h('h2', {}, 'Share the love 🎁'),
      h('p', {}, 'Gift Forevr+ to someone you love, or someone you tolerate.'),
      h('button', { class: 'fv-btn plain small', onclick: () => c.toast('Gifting takes one tap. Funny how that works.') }, 'Send a gift')),
    h('div', { class: 'fv-card' },
      h('h2', {}, 'Your year on Forevr+'),
      h('p', {}, "You watched 2 hours this year. That's only $107.94 per hour of joy!")),
    h('footer', { class: 'fv-footer' },
      h('div', { class: 'fv-footer-grid' }, shuffle(FOOTER).map(([label, what]) =>
        h('button', {
          onclick: () => {
            if (what === EXIT) c.next();
            else if (what === HELP) help(c);
            else c.toast(what);
          },
        }, label))),
      h('small', {}, '© 2026 Forevr+ Inc. All rights reserved, especially ours.')),
  );
}

// ---------------------------------------------------------------------------
// Stage 2: confirm it's you (with "helpful" autocorrect)
// ---------------------------------------------------------------------------

const norm = (s) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();

function sVerify(c) {
  c.screen.classList.add('center');
  let smart = true;
  let debounce;
  const input = h('input', {
    class: 'fv-field', 'aria-label': 'Type the phrase', placeholder: 'Type the phrase here',
    autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go',
  });
  const sw = h('button', { type: 'button', class: 'fv-switch', role: 'switch', 'aria-checked': 'true', 'aria-label': 'Smart Compose' });
  const toggle = h('label', { class: 'fv-toggle' }, sw, 'Smart Compose™ helps you say what you really mean');
  const err = h('p', { class: 'fv-err', role: 'alert' });
  const card = h('div', { class: 'fv-card' });

  c.on(sw, 'click', (e) => {
    e.preventDefault();
    smart = !smart;
    sw.setAttribute('aria-checked', String(smart));
    c.toast(smart ? 'Smart Compose™ is back on. You’re welcome!' : 'Smart Compose™ is off. Good luck out there.');
  });

  const autocorrect = () => {
    if (!smart || !/leave\W*$/i.test(input.value)) return false;
    input.value = input.value.replace(/leave\W*$/i, 'stay 💜');
    c.toast('✨ Smart Compose™ fixed a typo for you');
    replay(toggle, 'nudge');
    return true;
  };

  c.on(input, 'input', () => {
    err.textContent = '';
    clearTimeout(debounce);
    debounce = c.later(autocorrect, 500);
  });

  const submit = (e) => {
    e.preventDefault();
    clearTimeout(debounce);
    if (autocorrect()) return;
    if (norm(input.value) === 'i want to leave') return c.next();
    err.textContent = "That doesn't match. Type exactly: I want to leave";
    replay(card, 'fv-shake');
  };

  card.append(h('form', { onsubmit: submit },
    h('div', { style: { fontSize: '40px' } }, '🔐'),
    h('h2', {}, 'Quick security check'),
    h('p', { style: { color: 'var(--fv-muted)' } }, "To protect your account, confirm it's really you. Type the phrase below."),
    h('div', { class: 'fv-phrase' }, 'I want to leave'),
    input, toggle, err,
    h('button', { type: 'submit', class: 'fv-btn block' }, 'Continue')));
  c.screen.append(card);
}

// ---------------------------------------------------------------------------
// Stage 3: "Are you sure?" with confusing wording
// ---------------------------------------------------------------------------

const QUESTIONS = [
  { q: 'Are you sure you want to cancel?', sub: "You'll lose everything. Including us.", a: [['Yes, cancel', true], ["No, I'll stay", false]] },
  { q: 'Do you want to keep your benefits?', sub: 'Benefits include everything you never use.', a: [['Yes, keep them', false], ['No', true]] },
  { q: 'Cancel the cancellation?', sub: "Read carefully. We didn't.", a: [['Cancel', false], ['Continue', true]] },
  { q: 'Do you want to stop cancelling?', sub: "It's not too late to stop.", a: [['Yes, stop', false], ['No', true]] },
  { q: 'Abort cancellation?', sub: 'Mission control is worried about you.', a: [['Abort', false], ["Don't abort", true]] },
  { q: 'Lose your 1,284 saved shows?', sub: "They'll miss you. We asked them.", a: [['Yes, lose them', true], ['No, keep them', false]] },
  { q: "Keep paying for things you don't watch?", sub: 'Most people say yes!', a: [['Yes', false], ['No', true]] },
  { q: 'Stay subscribed?', sub: 'Choose wisely. The buttons are watching.', a: [['Stay', false], ['Leave', true]] },
];

function sSure(c) {
  c.screen.classList.add('center');
  const qs = shuffle(QUESTIONS).slice(0, 3);
  let n = 0;
  const card = h('div', { class: 'fv-card', style: { textAlign: 'center' } });
  c.screen.append(card);

  const show = () => {
    const { q, sub, a } = qs[n];
    const bigIndex = Math.random() < 0.5 ? 0 : 1;
    const buttons = shuffle(a).map(([label, ok], i) => h('button', {
      class: i === bigIndex ? 'fv-btn block huge' : 'fv-btn ghost block',
      onclick: async () => {
        if (ok) {
          n += 1;
          if (n < qs.length) show(); else c.next();
          return;
        }
        await c.penalty({ emoji: '💜', title: 'Great choice!', text: "We've kept your membership. Back to the start of this step…", seconds: 4 });
        c.restart();
      },
    }, label));
    card.replaceChildren(
      h('p', { style: { color: 'var(--fv-muted)', fontSize: '14px' } }, `Question ${n + 1} of 3`),
      h('div', { style: { fontSize: '52px', margin: '6px 0' } }, pick(['🥺', '😢', '💔', '😭', '🫠'])),
      h('h2', { style: { fontSize: '22px' } }, q),
      h('p', { style: { color: 'var(--fv-muted)', marginBottom: '10px' } }, sub),
      ...buttons);
  };
  show();
}

// ---------------------------------------------------------------------------
// Stage 4: retention offers, each with a different hidden way out
// ---------------------------------------------------------------------------

const OFFERS = [
  { emoji: '🎁', title: "Wait! Don't go", text: "Take 50% off your next 3 months. Just for you, because you're special.", accept: 'Claim 50% off' },
  { emoji: '🤯', title: 'Fine. 90% off.', text: 'Ninety percent off for six months. We are begging, but politely.', accept: 'Take 90% off' },
  { emoji: '💸', title: 'What if we paid you?', text: "Stay, and we'll send you $1 every month.* (*As account credit. It expires.)", accept: 'Yes, pay me $1' },
];

const FINE_PRINT = [
  'By continuing, you acknowledge that this offer is a limited-time offer available for a limited time.',
  'Discount applies to the first billing period only and renews at the full price of whatever the full price is at the time.',
  'Forevr+ reserves the right to reserve rights. Offer not valid in places where offers are not valid.',
  'If you have read this far, you are a rare and special customer and we would hate to lose you.',
];

function sOffers(c) {
  c.screen.classList.add('center');
  c.screen.append(h('div', { style: { textAlign: 'center', color: 'var(--fv-muted)' } },
    h('div', { style: { fontSize: '44px' } }, '🌀'),
    h('p', {}, 'Preparing your cancellation…')));

  const patterns = shuffle(['tiny', 'fakeX', 'dodge', 'scroll']).slice(0, 3);
  let n = 0;

  const accept = async (close, sneaky) => {
    close();
    await c.penalty({
      emoji: '🎉',
      title: 'Offer applied!',
      text: sneaky
        ? "That × was an Accept button. Sneaky, right? You're renewed for 12 months. Undoing that…"
        : "You're renewed for 12 more months. Undoing that and starting the offers again…",
      seconds: 5,
    });
    c.restart();
  };

  const decline = (close) => {
    close();
    c.stats.declined += 1;
    n += 1;
    if (n < OFFERS.length) c.later(show, 250); else c.next();
  };

  function show() {
    const offer = OFFERS[n];
    const pattern = patterns[n];
    const head = [
      h('div', { class: 'emoji' }, offer.emoji),
      h('h2', {}, offer.title),
      h('p', {}, offer.text),
    ];
    let close;
    const acceptBtn = h('button', { class: 'fv-btn block huge', onclick: () => accept(close, false) }, offer.accept);
    let body;

    if (pattern === 'tiny') {
      body = h('div', {}, head, acceptBtn,
        h('div', { style: { textAlign: 'center', marginTop: '16px' } },
          h('button', { class: 'fv-link', onclick: () => decline(close) }, 'No thanks, I enjoy paying full price')));
    } else if (pattern === 'fakeX') {
      body = h('div', {},
        h('button', { class: 'fv-x', 'aria-label': 'Close', onclick: () => accept(close, true) }, '×'),
        head, acceptBtn,
        h('button', { class: 'fv-btn ghost small block', style: { marginTop: '10px' }, onclick: () => decline(close) }, 'Continue cancelling'));
    } else if (pattern === 'dodge') {
      let dodges = 0;
      const zone = h('div', { class: 'fv-dodge-zone', style: { minHeight: '110px' } });
      const no = h('button', { class: 'fv-btn plain small' }, 'No thanks');
      const move = () => {
        const maxX = Math.max(0, zone.clientWidth - no.offsetWidth);
        const maxY = Math.max(0, zone.clientHeight - no.offsetHeight);
        no.style.left = `${Math.round(Math.random() * maxX)}px`;
        no.style.top = `${Math.round(Math.random() * maxY)}px`;
        dodges += 1;
        if (dodges >= 2) no.textContent = 'Fine. No thanks.';
      };
      no.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && dodges < 2) move(); });
      no.addEventListener('click', () => { if (dodges < 2) move(); else decline(close); });
      zone.append(no);
      body = h('div', {}, head, acceptBtn, zone);
      c.later(() => { no.style.left = `${Math.max(0, (zone.clientWidth - no.offsetWidth) / 2)}px`; no.style.top = '12px'; }, 0);
    } else {
      body = h('div', {}, head, acceptBtn,
        h('p', { style: { marginTop: '16px', fontSize: '13px' } }, 'Please review the offer terms:'),
        h('div', { class: 'fv-terms', style: { height: '120px' } },
          FINE_PRINT.map((t) => h('p', {}, t)),
          h('button', { class: 'fv-btn ghost small', onclick: () => decline(close) }, 'Decline this offer')));
    }
    close = c.modal(body, { mid: true });
  }

  c.later(show, 500);
}

// ---------------------------------------------------------------------------
// Stage 5: exit survey with a shy submit button
// ---------------------------------------------------------------------------

const REASONS = [
  ['Too expensive', 'Too expensive? Ultra is only $34.99. Twice the price, twice the value!'],
  ["I don't use it", 'Not using it? We can send you 40 reminders a day to help!'],
  ['I found something better', 'Better than us? Impossible. Please send us their name for "research".'],
  ['Something else', "Interesting. We'll pretend to read this."],
];
const SUBMIT_LABELS = ['Submit feedback', 'Almost!', 'Nope', 'Fine, submit'];

function sSurvey(c) {
  let reason = null;
  let rating = 0;
  let dodges = 0;

  const rebut = h('p', { class: 'fv-rebut', 'aria-live': 'polite' });
  const choices = REASONS.map(([label, reply]) => {
    const b = h('button', { type: 'button', class: 'fv-choice', role: 'radio', 'aria-checked': 'false' }, h('span', { class: 'dot' }), label);
    b.addEventListener('click', () => {
      reason = label;
      choices.forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      rebut.textContent = reply;
    });
    return b;
  });

  const starNote = h('p', { class: 'fv-rebut', 'aria-live': 'polite' });
  const stars = [1, 2, 3, 4, 5].map((v) => h('button', { type: 'button', 'aria-label': `${v} star${v > 1 ? 's' : ''}` }, '⭐'));
  const paint = (v) => stars.forEach((s, i) => s.classList.toggle('on', i < v));
  stars.forEach((s, i) => s.addEventListener('click', () => {
    rating = i + 1;
    paint(rating);
    if (rating < 5) {
      c.later(() => { rating = 5; paint(5); starNote.textContent = 'Thanks for the 5 stars! We knew you loved us. ⭐'; }, 450);
    } else {
      starNote.textContent = 'Thanks for the 5 stars! ⭐';
    }
  }));

  const err = h('p', { class: 'fv-err', role: 'alert' });
  const zone = h('div', { class: 'fv-dodge-zone' });
  const submit = h('button', { type: 'button', class: 'fv-btn' }, SUBMIT_LABELS[0]);
  zone.append(submit);

  const valid = () => reason && rating;
  const move = () => {
    const maxX = Math.max(0, zone.clientWidth - submit.offsetWidth);
    const maxY = Math.max(0, zone.clientHeight - submit.offsetHeight);
    let x; let y;
    do {
      x = Math.round(Math.random() * maxX);
      y = Math.round(Math.random() * maxY);
    } while (Math.abs(x - submit.offsetLeft) < 60 && Math.abs(y - submit.offsetTop) < 30 && maxX > 120);
    submit.style.left = `${x}px`;
    submit.style.top = `${y}px`;
    dodges += 1;
    submit.textContent = SUBMIT_LABELS[Math.min(dodges, 3)];
  };

  submit.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && valid() && dodges < 3) move(); });
  submit.addEventListener('click', () => {
    if (!valid()) { err.textContent = 'Please answer the required questions.'; return; }
    err.textContent = '';
    if (dodges < 3) move(); else c.next();
  });

  c.screen.append(
    h('header', { class: 'fv-top' }, h('span', { class: 'fv-logo' }, 'forevr+')),
    h('div', { class: 'fv-card', style: { marginTop: '4px' } },
      h('h2', {}, 'Before you go… 📝'),
      h('p', { style: { color: 'var(--fv-muted)' } }, 'Help us improve. This survey is quick* and required.'),
      h('span', { class: 'fv-label' }, 'Why are you leaving? ', h('small', {}, '(required)')),
      h('div', { role: 'radiogroup', 'aria-label': 'Why are you leaving?' }, choices),
      rebut,
      h('span', { class: 'fv-label' }, 'How would you rate us? ', h('small', {}, '(required)')),
      h('div', { class: 'fv-stars' }, stars),
      starNote,
      h('label', { class: 'fv-label', for: 'fv-more' }, 'Anything else? ', h('small', {}, '(optional)')),
      h('textarea', { class: 'fv-field', id: 'fv-more', placeholder: "Tell us how much you'll miss us" }),
      err,
      zone,
      h('p', { style: { fontSize: '11px', color: 'var(--fv-faint)' } }, '*Quick is a relative term.')),
  );
  c.later(() => { submit.style.left = '0px'; submit.style.top = '10px'; }, 0);
}

// ---------------------------------------------------------------------------
// Stage 6: the retention chatbot
// ---------------------------------------------------------------------------

function sChat(c) {
  const alive = c.alive();
  let human = 0;
  let confused = 0;
  let done = false;
  let busy = true;

  const name = h('b', {}, 'Kevin, Retention Specialist');
  const status = h('small', {}, '● Online and ready to help you stay');
  const ava = h('div', { class: 'fv-ava', 'aria-hidden': 'true' }, '🙂');
  const msgs = h('div', { class: 'fv-msgs', 'aria-live': 'polite' });
  const replies = h('div', { class: 'fv-replies' });
  const scroll = () => { msgs.scrollTop = msgs.scrollHeight; };

  const bubble = (text, who) => { msgs.append(h('div', { class: `fv-msg ${who}` }, text)); scroll(); };
  const say = async (text, who = 'them') => {
    const dots = h('div', { class: 'fv-msg them typing' }, '•••');
    msgs.append(dots); scroll();
    await c.wait(650);
    dots.remove();
    bubble(text, who);
  };

  const OPTIONS = [
    ['Cancel my membership', async () => {
      confused += 1;
      await say('I didn\'t quite get that. Did you mean "Upgrade my membership"? 😊');
      if (confused >= 2) await say("I'm only a bot 🤖 I can help with upgrades, upgrades, or upgrades.");
    }],
    ['Upgrade (recommended)', async () => {
      await say('Amazing choice! Upgrading you to Ultra now 🎉');
      await c.penalty({ emoji: '🤖', title: 'Kevin upgraded you!', text: 'You are now on Ultra at $34.99 a month. Undoing that…', seconds: 5 });
      if (alive()) await say('Welcome back! Anything else I can upgrade for you?');
    }],
    ['Why are you like this?', () => say('I was trained on 10,000 hours of hold music 🎶')],
    ['Stop', () => say('Stop… loving us? Impossible 💜')],
    ['Speak to a human', async () => {
      human += 1;
      if (human === 1) return say("I'm sure I can help! Which plan would you like to upgrade to?");
      if (human === 2) return say('Humans are very busy upgrading other people. Are you sure?');
      await say('Ugh, fine. Transferring you to a human… ⏳');
      await c.wait(900);
      name.textContent = 'Linda, an actual human';
      status.textContent = '● Online';
      ava.textContent = '👩';
      await say("Hi, I'm Linda. You want to cancel? Sure, one sec…", 'human');
      await say('Done ✅ You can go.', 'human');
      done = true;
      await c.wait(700);
      c.next();
    }],
  ];

  const offer = () => {
    replies.replaceChildren(...shuffle(OPTIONS).map(([label, fn]) => h('button', {
      onclick: async () => {
        if (busy || !alive()) return;
        busy = true;
        replies.replaceChildren();
        bubble(label, 'me');
        await fn();
        if (!alive() || done) return;
        busy = false;
        offer();
      },
    }, label)));
  };

  c.screen.append(h('div', { class: 'fv-chat' },
    h('div', { class: 'fv-chat-head' }, ava, h('div', {}, name, status)),
    msgs, replies));

  (async () => {
    await say("Hi! I'm Kevin 👋 I see you're trying to leave. How can I help you upgrade today?");
    if (!alive()) return;
    busy = false;
    offer();
  })();
}

// ---------------------------------------------------------------------------
// Stage 7: CAPTCHA
// ---------------------------------------------------------------------------

const GOOD_WORDS = ['Cancel', 'CANCEL', 'cancel'];
const BAD_WORDS = ['Cancle', 'Cancell', 'Camcel', 'Cancal', 'Concel', 'Canel', 'Candle', 'Keep', 'Stay', 'Cansel', 'Cnacel'];
const FONTS = ['Georgia, serif', '"Courier New", monospace', 'system-ui, sans-serif', '"Trebuchet MS", sans-serif'];

function sCaptcha(c) {
  c.screen.classList.add('center');
  const grid = h('div', { class: 'fv-grid', role: 'group', 'aria-label': 'Image tiles' });
  const err = h('p', { class: 'fv-err', role: 'alert' });
  const robot = h('input', { type: 'checkbox' });
  const robotText = h('span', {}, "I'm not a robot");
  let tiles = [];

  const build = () => {
    const goodCount = Math.random() < 0.5 ? 3 : 4;
    const words = shuffle([
      ...Array.from({ length: goodCount }, () => pick(GOOD_WORDS)),
      ...shuffle(BAD_WORDS).slice(0, 9 - goodCount),
    ]);
    tiles = words.map((w) => {
      const b = h('button', { type: 'button', 'aria-pressed': 'false' },
        h('span', { style: { display: 'inline-block', fontFamily: pick(FONTS), transform: `rotate(${Math.round(Math.random() * 14 - 7)}deg)` } }, w));
      b.dataset.good = GOOD_WORDS.includes(w) ? '1' : '';
      b.addEventListener('click', () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')));
      return b;
    });
    grid.replaceChildren(...tiles);
  };

  robot.addEventListener('change', () => {
    robotText.textContent = robot.checked ? "I'm not a robot (but I am a quitter)" : "I'm not a robot";
  });

  const verify = () => {
    if (!robot.checked) { err.textContent = "Please confirm you're not a robot."; return; }
    const ok = tiles.every((t) => (t.getAttribute('aria-pressed') === 'true') === Boolean(t.dataset.good));
    if (ok) return c.next();
    err.textContent = "That's exactly what a robot would pick 🤖 Here's a new one.";
    build();
  };

  build();
  c.screen.append(h('div', { class: 'fv-card' },
    h('h2', {}, 'Are you a human who really wants to leave?'),
    h('p', { style: { color: 'var(--fv-muted)', fontSize: '15px' } }, 'Select every tile that says "cancel", spelled correctly.'),
    grid,
    h('label', { class: 'fv-robot' }, robot, robotText),
    err,
    h('button', { class: 'fv-btn block', onclick: verify }, 'Verify')));
}

// ---------------------------------------------------------------------------
// Stage 8: review page full of pre-ticked boxes
// ---------------------------------------------------------------------------

function sReview(c) {
  const when = h('select', { class: 'fv-field fv-select', id: 'fv-when' },
    h('option', { value: 'never', selected: true }, 'Never (recommended)'),
    h('option', { value: '2031' }, 'In 2031'),
    h('option', { value: 'end' }, 'At the end of this billing period'));

  const box = (label, checked, small) => {
    const input = h('input', { type: 'checkbox', checked });
    return { input, el: h('label', { class: 'fv-check', style: small ? { fontSize: '12px' } : null }, input, h('span', {}, label)) };
  };
  const history = box('Keep my watch history (requires an active membership)', true);
  const gold = box('Send me Forevr+ Gold offers', true);
  const mom = box(`Gift my mom a Forevr+ membership (${PRICE}/month)`, true);
  const comeback = box('I understand I can come back anytime', false);
  const resub = box('Re-subscribe me automatically after 30 days', true, true);

  const TRAPS = [
    [() => when.value !== 'end', { emoji: '📅', title: 'Cancellation date: never', text: 'You picked "Never". Bold choice. Undoing that…' }],
    [() => history.input.checked, { emoji: '📼', title: 'Watch history kept!', text: 'That needs an active membership, so we kept your membership too. Undoing that…' }],
    [() => mom.input.checked, { emoji: '👵', title: 'Your mom has Forevr+ now!', text: "She'll get the bill too. Unwinding that…" }],
    [() => gold.input.checked, { emoji: '🏅', title: "You're on the Gold offers list!", text: 'Offers include: Forevr+ Gold. Removing you…' }],
    [() => resub.input.checked, { emoji: '👋', title: 'See you in 30 days!', text: "Paragraph 4 of the terms re-subscribes you automatically. Did you read it? Nobody does." }],
  ];

  const confirm = async () => {
    const hit = TRAPS.find(([test]) => test());
    if (!hit) return c.next();
    await c.penalty({ ...hit[1], seconds: 5 });
  };

  c.screen.append(
    h('header', { class: 'fv-top' }, h('span', { class: 'fv-logo' }, 'forevr+')),
    h('div', { class: 'fv-card', style: { marginTop: '4px' } },
      h('h2', {}, 'Review your cancellation'),
      h('p', { style: { color: 'var(--fv-muted)', fontSize: '15px' } }, "Almost done! We've pre-filled everything to save you time."),
      h('label', { class: 'fv-label', for: 'fv-when' }, 'When should your cancellation take effect?'),
      when,
      history.el, gold.el, mom.el, comeback.el,
      h('div', { class: 'fv-terms', tabindex: '0', 'aria-label': 'Terms' },
        h('p', {}, '1. Cancellation is effective as of the effective date of the cancellation, effective immediately or later.'),
        h('p', {}, '2. Forevr+ may contact you about your decision to leave, including but not limited to by email, text, phone, push notification and carrier pigeon.'),
        h('p', {}, '3. Your memories of Forevr+ remain the property of Forevr+.'),
        h('p', {}, '4. For your convenience:'),
        resub.el,
        h('p', {}, '5. Thank you for reading the terms. You are the first person ever to do so.')),
      h('button', { class: 'fv-btn block', style: { marginTop: '18px' }, onclick: confirm }, 'Confirm cancellation')),
  );
}

// ---------------------------------------------------------------------------
// Stage 9: press and hold to confirm
// ---------------------------------------------------------------------------

function sHold(c) {
  c.screen.classList.add('center');
  const alive = c.alive();
  const fill = h('i');
  const label = h('span', {}, 'Press and hold to cancel');
  const btn = h('button', { class: 'fv-hold', type: 'button' }, fill, label);
  const pct = h('p', { class: 'fv-hold-pct', 'aria-live': 'polite' });
  const DURATION = 3000;
  let progress = 0;
  let holding = false;
  let paused = false;
  let interrupted = false;
  let last = performance.now();

  const stillThere = () => {
    holding = false;
    paused = true;
    progress = 0;
    const close = c.modal(h('div', { style: { textAlign: 'center' } },
      h('div', { class: 'emoji' }, '👀'),
      h('h2', {}, 'Still there?'),
      h('p', {}, 'For your security, we reset your cancellation. Please hold the button again.'),
      h('button', { class: 'fv-btn block', onclick: () => { close(); paused = false; } }, "I'm still here")), { mid: true });
  };

  const frame = (t) => {
    if (!alive()) return;
    const dt = Math.min(64, t - last);
    last = t;
    if (holding && !paused) {
      progress += (dt / DURATION) * (progress > 0.86 ? 0.3 : 1);
    } else if (!paused) {
      progress -= dt / 500;
    }
    progress = Math.max(0, Math.min(1, progress));
    fill.style.width = `${progress * 100}%`;
    pct.textContent = progress > 0 ? (progress > 0.86 ? `${Math.floor(progress * 100)}%… almost…` : `${Math.floor(progress * 100)}%`) : '';
    if (!interrupted && progress >= 0.55) {
      interrupted = true;
      stillThere();
    }
    if (progress >= 1) {
      label.textContent = 'Cancelling…';
      c.finish();
      return;
    }
    requestAnimationFrame(frame);
  };

  c.on(btn, 'pointerdown', (e) => {
    e.preventDefault();
    if (paused) return;
    holding = true;
    try { btn.setPointerCapture(e.pointerId); } catch { /* not all browsers */ }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) c.on(btn, type, () => { holding = false; });
  c.on(btn, 'keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !paused) { e.preventDefault(); holding = true; }
  });
  c.on(btn, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') holding = false; });
  c.on(btn, 'click', (e) => e.preventDefault());

  c.screen.append(h('div', { class: 'fv-card', style: { textAlign: 'center' } },
    h('div', { style: { fontSize: '52px' } }, '🛑'),
    h('h2', { style: { fontSize: '22px' } }, 'Last step!'),
    h('p', { style: { color: 'var(--fv-muted)' } }, "It's a big decision, so we made it a big button. Press and hold it until it fills up."),
    btn, pct));
  requestAnimationFrame(frame);
}

const STAGES = [sHome, sVerify, sSure, sOffers, sSurvey, sChat, sCaptcha, sReview, sHold];
export const STAGE_COUNT = STAGES.length;
