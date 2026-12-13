#!/usr/bin/env node
// One-command deploy to Cloudflare:  npm run setup
//
// 1. Logs you in to Cloudflare (opens a browser the first time)
// 2. Creates the D1 database and writes its id into wrangler.jsonc
// 3. Creates the leaderboard tables
// 4. Deploys the site with a random SECRET for signing run timings
// 5. Writes your live URL into the link-preview tags and redeploys
//
// Safe to run again: it skips whatever is already done.

import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { setUrl, currentUrl } from './set-url.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const CONFIG = `${root}wrangler.jsonc`;
const PLACEHOLDER = '00000000-0000-0000-0000-000000000000';
const DB_NAME = 'try-to-cancel';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function wrangler(args, { capture = false, quiet = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['wrangler', ...args], {
      cwd: root,
      stdio: ['inherit', capture ? 'pipe' : 'inherit', quiet ? 'pipe' : 'inherit'],
      shell: process.platform === 'win32',
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    });
    let out = '';
    child.stdout?.on('data', (d) => { out += d; if (!quiet) process.stdout.write(d); });
    child.stderr?.on('data', (d) => { out += d; });
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(Object.assign(new Error(`wrangler ${args.slice(0, 2).join(' ')} failed`), { out }))));
  });
}

const say = (msg) => console.log(`\n\x1b[1m▶ ${msg}\x1b[0m`);

async function ensureLogin() {
  say('Checking your Cloudflare login');
  try {
    await wrangler(['whoami', '--json'], { capture: true, quiet: true });
    console.log('Logged in.');
  } catch {
    console.log('Opening a browser so you can log in to Cloudflare (free account is fine)…');
    await wrangler(['login']);
  }
}

async function ensureDatabase() {
  say('Setting up the leaderboard database');
  let config = readFileSync(CONFIG, 'utf8');
  if (!config.includes(PLACEHOLDER)) {
    console.log('Database already configured in wrangler.jsonc.');
    return;
  }
  let id = null;
  try {
    const out = await wrangler(['d1', 'create', DB_NAME, '--no-update-config'], { capture: true });
    id = out.match(UUID)?.[0];
  } catch (err) {
    if (!/already exists/i.test(err.out || '')) throw err;
    console.log(`A database called ${DB_NAME} already exists, using it.`);
  }
  if (!id) {
    const info = await wrangler(['d1', 'info', DB_NAME, '--json'], { capture: true, quiet: true });
    id = info.match(UUID)?.[0];
  }
  if (!id) throw new Error('Could not find the database id. Run: npx wrangler d1 list');
  config = config.replace(PLACEHOLDER, id);
  writeFileSync(CONFIG, config);
  console.log(`Saved database id ${id} to wrangler.jsonc.`);
}

async function hasSecret() {
  try {
    const out = await wrangler(['secret', 'list', '--format', 'json'], { capture: true, quiet: true });
    return /"SECRET"/.test(out);
  } catch {
    return false; // the Worker doesn't exist yet
  }
}

async function deploy() {
  const needSecret = !(await hasSecret());
  const args = ['deploy'];
  const secretsFile = `${root}.deploy-secrets.json`;
  if (needSecret) {
    writeFileSync(secretsFile, JSON.stringify({ SECRET: randomBytes(32).toString('hex') }));
    args.push('--secrets-file', secretsFile);
  }
  try {
    const out = await wrangler(args, { capture: true });
    return out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i)?.[0] || null;
  } catch (err) {
    if (/workers\.dev subdomain/i.test(err.out || '')) {
      console.error('\nCloudflare needs you to pick a free workers.dev subdomain first.');
      console.error('Open https://dash.cloudflare.com, go to Workers & Pages, choose a subdomain, then run npm run setup again.');
    }
    throw err;
  } finally {
    if (needSecret) unlinkSync(secretsFile);
  }
}

async function main() {
  await ensureLogin();
  await ensureDatabase();

  say('Creating the leaderboard tables');
  await wrangler(['d1', 'migrations', 'apply', 'DB', '--remote']);

  say('Deploying');
  const url = await deploy();

  if (url && !currentUrl()) {
    say(`Pointing the link preview at ${url}`);
    setUrl(url);
    await deploy();
  }

  const live = currentUrl() || url;
  console.log(`\n\x1b[1m✔ Live at ${live || 'your workers.dev URL (see above)'}\x1b[0m`);
  console.log(`
Next:
  1. Fill in public/config.js (your X handle, donation links, sponsor), then run: npm run deploy
  2. Using your own domain? Add it in the Cloudflare dashboard (Workers & Pages > try-to-cancel > Settings > Domains),
     then run: npm run set-url -- https://your-domain.com && npm run deploy
  3. Check the link preview before posting: paste your URL into a draft post on X.
`);
}

main().catch((err) => {
  console.error(`\n✖ ${err.message}`);
  process.exit(1);
});
