#!/usr/bin/env node
// Writes your site's public URL into the link-preview tags in public/index.html.
// X and other sites need absolute URLs there to show the preview image.
//   npm run set-url -- https://trytocancel.com

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const INDEX = fileURLToPath(new URL('../public/index.html', import.meta.url));

/** The URL currently written into index.html, or null if it still has relative paths. */
export function currentUrl() {
  const html = readFileSync(INDEX, 'utf8');
  const m = html.match(/<meta property="og:url" content="(https?:\/\/[^"]+)">/);
  return m ? m[1].replace(/\/$/, '') : null;
}

export function setUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Not a URL: ${raw}`);
  }
  if (url.protocol !== 'https:') throw new Error('Use an https:// URL.');
  const base = url.origin;
  let html = readFileSync(INDEX, 'utf8');
  const set = (re, value) => {
    if (!re.test(html)) throw new Error(`Could not find ${re} in index.html`);
    html = html.replace(re, value);
  };
  set(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${base}/">`);
  set(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${base}/og.png">`);
  set(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${base}/og.png">`);
  set(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${base}/">`);
  writeFileSync(INDEX, html);
  console.log(`Link preview now points at ${base}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage: npm run set-url -- https://your-domain.com');
    process.exit(1);
  }
  try {
    setUrl(arg);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
