// End-to-end playthrough against a running dev server (npm run dev).
//   BASE=http://127.0.0.1:8787 SHOTS=/tmp/shots node test/e2e.mjs
// Plays every stage, falls into one trap on purpose, submits to the
// leaderboard, then checks the give-up path. Exits non-zero on failure.

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOTS = process.env.SHOTS || '';
const MOBILE = process.env.DESKTOP ? null : { width: 390, height: 844 };
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const ANSWERS = {
  'Are you sure you want to cancel?': 'Yes, cancel',
  'Do you want to keep your benefits?': 'No',
  'Cancel the cancellation?': 'Continue',
  'Do you want to stop cancelling?': 'No',
  'Abort cancellation?': "Don't abort",
  'Lose your 1,284 saved shows?': 'Yes, lose them',
  "Keep paying for things you don't watch?": 'No',
  'Stay subscribed?': 'Leave',
};

let shot = 0;
async function snap(page, name) {
  if (!SHOTS) return;
  shot += 1;
  await page.screenshot({ path: `${SHOTS}/${String(shot).padStart(2, '0')}-${name}.png` });
}

const fail = (msg) => { throw new Error(msg); };
const step = async (page) => (await page.locator('#hud-step').textContent()).trim();

async function waitStep(page, n) {
  await page.waitForFunction((n) => document.querySelector('#hud-step').textContent.startsWith(`Step ${n} `), n, { timeout: 15000 });
}

async function play(page, { trap = false } = {}) {
  await page.goto(BASE);
  await page.waitForSelector('.ledger li');
  await snap(page, 'landing');
  await page.click('#start');
  await waitStep(page, 1);
  await snap(page, 'stage1-home');

  // 1. Find the exit (optionally fall for the upgrade trap first)
  if (trap) {
    await page.getByRole('button', { name: 'Upgrade for $34.99' }).click();
    await page.waitForSelector('.fv-penalty');
    await snap(page, 'penalty');
    await page.waitForSelector('.fv-penalty', { state: 'detached', timeout: 10000 });
  }
  await page.getByRole('button', { name: 'Settings' }).click();
  await snap(page, 'stage1-settings');
  await page.getByRole('button', { name: '❓  Help center' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Manage membership' }).click();

  // 2. Security phrase with autocorrect
  await waitStep(page, 2);
  const input = page.getByLabel('Type the phrase');
  await input.fill('I want to leave');
  await page.waitForTimeout(700);
  const corrected = await input.inputValue();
  if (!corrected.includes('stay')) fail(`autocorrect did not fire: ${corrected}`);
  await snap(page, 'stage2-autocorrect');
  await page.getByRole('switch', { name: 'Smart Compose' }).click();
  await input.fill('I want to leave');
  await page.getByRole('button', { name: 'Continue' }).click();

  // 3. Trick questions
  await waitStep(page, 3);
  await snap(page, 'stage3-question');
  for (let i = 0; i < 3; i++) {
    const q = (await page.locator('.fv-card h2').textContent()).trim();
    const a = ANSWERS[q] || fail(`unknown question ${q}`);
    await page.getByRole('button', { name: a, exact: true }).click();
  }

  // 4. Retention offers
  await waitStep(page, 4);
  for (let i = 0; i < 3; i++) {
    await page.waitForSelector('.fv-modal');
    await page.waitForTimeout(150);
    await snap(page, `stage4-offer${i + 1}`);
    const modal = page.locator('.fv-modal');
    if (await modal.getByText('No thanks, I enjoy paying full price').count()) {
      await modal.getByText('No thanks, I enjoy paying full price').click();
    } else if (await modal.getByText('Continue cancelling').count()) {
      await modal.getByText('Continue cancelling').click();
    } else if (await modal.getByText('Decline this offer').count()) {
      await modal.getByText('Decline this offer').click();
    } else {
      // The button may already have dodged the stationary mouse, so click until it's gone.
      const no = page.locator('.fv-modal .fv-dodge-zone button');
      for (let k = 0; k < 3 && await no.count(); k++) await no.evaluate((el) => el.click());
    }
    await page.waitForTimeout(400);
  }

  // 5. Survey
  await waitStep(page, 5);
  await page.getByRole('radio', { name: 'Too expensive' }).click();
  await page.getByRole('button', { name: '2 stars' }).click();
  await page.waitForTimeout(600);
  const note = await page.locator('.fv-rebut').nth(1).textContent();
  if (!note.includes('5 stars')) fail('star rating did not bump to 5');
  await snap(page, 'stage5-survey');
  const submit = page.locator('.fv-dodge-zone button');
  for (let k = 0; k < 4; k++) {
    if (!(await submit.count())) break;
    await submit.evaluate((el) => el.click());
    await page.waitForTimeout(80);
  }

  // 6. Chatbot
  await waitStep(page, 6);
  for (let k = 0; k < 3; k++) {
    const btn = page.locator('.fv-replies button', { hasText: 'Speak to a human' });
    await btn.waitFor({ timeout: 8000 });
    await btn.click();
  }
  await page.waitForSelector('.fv-msg.human', { timeout: 8000 });
  await snap(page, 'stage6-chat');

  // 7. CAPTCHA
  await waitStep(page, 7);
  const tiles = page.locator('.fv-grid button');
  for (let k = 0; k < 9; k++) {
    const text = (await tiles.nth(k).textContent()).trim();
    if (['Cancel', 'CANCEL', 'cancel'].includes(text)) await tiles.nth(k).click();
  }
  await page.locator('.fv-robot input').check();
  await snap(page, 'stage7-captcha');
  await page.getByRole('button', { name: 'Verify' }).click();

  // 8. Review page
  await waitStep(page, 8);
  await snap(page, 'stage8-review');
  await page.locator('#fv-when').selectOption('end');
  const boxes = page.locator('.fv-card input[type=checkbox]');
  for (let k = 0; k < await boxes.count(); k++) {
    if (await boxes.nth(k).isChecked()) await boxes.nth(k).uncheck();
  }
  await page.getByRole('button', { name: 'Confirm cancellation' }).click();

  // 9. Hold to cancel
  await waitStep(page, 9);
  const hold = page.locator('.fv-hold');
  const box = await hold.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForSelector('text=Still there?', { timeout: 6000 });
  await page.mouse.up();
  await snap(page, 'stage9-still-there');
  await page.getByRole('button', { name: "I'm still here" }).click();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForSelector('.fv-done', { timeout: 10000 });
  await page.mouse.up();
  await snap(page, 'done');

  await page.waitForSelector('#result:not([hidden])', { timeout: 10000 });
  await page.waitForTimeout(800);
  await snap(page, 'result');
}

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: MOBILE || { width: 1280, height: 860 }, deviceScaleFactor: 1, hasTouch: false });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const t0 = Date.now();
  await play(page, { trap: true });
  const receipt = await page.locator('#receipt').textContent();
  if (!/Traps fallen for\s*1/.test(receipt)) fail(`receipt should show 1 trap: ${receipt}`);
  if (!/Offers declined\s*3/.test(receipt)) fail(`receipt should show 3 declined offers: ${receipt}`);
  console.log(`played through in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  // leaderboard
  const name = `Tester ${Math.floor(Math.random() * 9000 + 1000)}`;
  if (await page.locator('#claim').isHidden()) fail('claim form hidden (server result missing?)');
  await page.fill('#claim-name', name);
  await page.click('#claim button[type=submit]');
  await page.waitForFunction(() => /You're|on the board/.test(document.querySelector('#claim-msg').textContent));
  console.log('claim:', await page.locator('#claim-msg').textContent());
  if (!(await page.locator('#ledger-result li.me').count())) fail('own entry not highlighted on the board');
  await snap(page, 'result-claimed');
  const href = await page.locator('#share-x').getAttribute('href');
  if (!href.startsWith('https://x.com/intent/tweet?')) fail(`bad share link ${href}`);
  console.log('share:', decodeURIComponent(href).slice(0, 160));

  // receipt image renders
  const dl = page.waitForEvent('download');
  await page.click('#share-img');
  const file = await dl;
  if (SHOTS) await file.saveAs(`${SHOTS}/receipt.png`);
  console.log('receipt image:', await file.suggestedFilename());

  // give up path
  await page.click('#again');
  await waitStep(page, 1);
  await page.click('#give-up');
  await page.getByRole('button', { name: 'Give up', exact: true }).click();
  await page.waitForSelector('#result:not([hidden])');
  const gaveUp = await page.locator('#receipt').textContent();
  if (!gaveUp.includes('Gave up at')) fail('give-up receipt missing');
  if (!(await page.locator('#claim').isHidden())) fail('claim should be hidden after giving up');
  await page.waitForTimeout(700);
  await snap(page, 'result-gave-up');

  // challenge link banner
  await page.goto(`${BASE}/?c=83456&n=Priya`);
  const banner = await page.locator('#challenge').textContent();
  if (!banner.includes('Priya cancelled in 1:23.5')) fail(`challenge banner wrong: ${banner}`);

  if (errors.length) fail(`browser errors:\n${errors.join('\n')}`);
  console.log('E2E PASS');
} finally {
  await browser.close();
}
