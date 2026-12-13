// Pure helpers shared by the Worker. No Cloudflare-specific APIs here,
// so they can be unit tested with plain Node (node --test).

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(str) {
  const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const keyCache = new Map();
async function hmacKey(secret) {
  if (!keyCache.has(secret)) {
    keyCache.set(secret, crypto.subtle.importKey(
      'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'],
    ));
  }
  return keyCache.get(secret);
}

/** Sign a small JSON payload. Returns "<payload>.<signature>", both base64url. */
export async function signToken(payload, secret) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body));
  return `${body}.${b64url(new Uint8Array(sig))}`;
}

/** Returns the payload if the signature is valid, otherwise null. */
export async function verifyToken(token, secret) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    const ok = await crypto.subtle.verify(
      'HMAC', await hmacKey(secret), unb64url(parts[1]), enc.encode(parts[0]),
    );
    if (!ok) return null;
    return JSON.parse(dec.decode(unb64url(parts[0])));
  } catch {
    return null;
  }
}

// ---------- Names ----------

const NAME_OK = /^[\p{L}\p{M}\p{N} _.\-@'!?&+]+$/u;

/** Normalise a display name. Returns null when it is not acceptable. */
export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if ([...name].length < 2 || [...name].length > 20) return null;
  if (!NAME_OK.test(name)) return null;
  return name;
}

/** Key used to keep one leaderboard row per name. */
export function nameKey(name) {
  return name.toLowerCase().replace(/\s+/g, ' ').trim();
}

const LEET = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '+': 't' };
const deLeet = (s) => s.toLowerCase().replace(/[0-9!@$+]/g, (c) => LEET[c] || c);

// Matched anywhere in the squashed name (letters only).
const BLOCK_ANYWHERE = [
  'fuck', 'fuk', 'shit', 'bitch', 'asshole', 'nigg', 'niga', 'fagg', 'whore', 'slut',
  'porn', 'hitler', 'retard', 'motherf', 'bastard', 'dildo', 'penis', 'vagina', 'forevr',
];
// Matched only as whole words, because they hide inside innocent names
// (Scunthorpe, Dickens, Hancock, Cassandra, Nazir...).
const BLOCK_WORDS = new Set([
  'cunt', 'dick', 'dicks', 'cock', 'cocks', 'pussy', 'rape', 'rapist', 'nazi', 'nazis',
  'kike', 'spic', 'chink', 'fag', 'fags', 'anal', 'anus', 'tits', 'twat', 'wank', 'wanker',
  'cum', 'sex', 'coon', 'jizz', 'ass', 'arse', 'admin', 'moderator', 'mod', 'official',
]);

export function isBlockedName(name) {
  const lower = deLeet(name);
  const squashed = lower.replace(/[^a-z]/g, '');
  if (BLOCK_ANYWHERE.some((w) => squashed.includes(w))) return true;
  const words = lower.split(/[\s_\-]+/).map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean);
  return words.some((w) => BLOCK_WORDS.has(w));
}

// ---------- Stats ----------

/** Runs are grouped into one-second buckets; everything past 10 minutes shares one. */
export const BUCKET_CAP = 600;
export const bucketFor = (ms) => Math.min(BUCKET_CAP, Math.max(0, Math.floor(ms / 1000)));

/** Share of recorded runs that were slower than `ms`. null when nothing is recorded yet. */
export function fasterThanShare(buckets, ms) {
  const mine = bucketFor(ms);
  let total = 0;
  let slower = 0;
  for (const { sec, n } of buckets) {
    total += n;
    if (sec > mine) slower += n;
  }
  return total ? slower / total : null;
}

export const dayKey = (ts) => new Date(ts).toISOString().slice(0, 10);
