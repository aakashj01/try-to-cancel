import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  signToken, verifyToken, cleanName, nameKey, isBlockedName,
  fasterThanShare, bucketFor, dayKey, BUCKET_CAP,
} from '../src/lib.js';

const SECRET = 'test-secret-please-ignore';

test('signed token round-trips', async () => {
  const tok = await signToken({ rid: 'abc', t0: 123 }, SECRET);
  assert.deepEqual(await verifyToken(tok, SECRET), { rid: 'abc', t0: 123 });
});

test('tampered token is rejected', async () => {
  const tok = await signToken({ rid: 'abc', t0: 123 }, SECRET);
  const [body, sig] = tok.split('.');
  const forged = Buffer.from(JSON.stringify({ rid: 'abc', t0: 999 })).toString('base64url');
  assert.equal(await verifyToken(`${forged}.${sig}`, SECRET), null);
  assert.equal(await verifyToken(`${body}.${sig}x`, SECRET), null);
  assert.equal(await verifyToken(tok, 'other-secret'), null);
  assert.equal(await verifyToken('garbage', SECRET), null);
  assert.equal(await verifyToken('', SECRET), null);
  assert.equal(await verifyToken(null, SECRET), null);
});

test('cleanName trims, collapses spaces and enforces length', () => {
  assert.equal(cleanName('  Priya   K  '), 'Priya K');
  assert.equal(cleanName('@speedy_cancel'), '@speedy_cancel');
  assert.equal(cleanName('Zoë'), 'Zoë');
  assert.equal(cleanName('a'), null);
  assert.equal(cleanName('x'.repeat(21)), null);
  assert.equal(cleanName('<script>'), null);
  assert.equal(cleanName('hi​there'), null);
  assert.equal(cleanName(42), null);
});

test('nameKey is case and space insensitive', () => {
  assert.equal(nameKey('Priya K'), nameKey('priya k'));
  assert.equal(nameKey('@Speedy'), nameKey('@speedy'));
});

test('blocked names catch obvious abuse and leetspeak', () => {
  assert.equal(isBlockedName('fuck you'), true);
  assert.equal(isBlockedName('f.u.c.k'), true);
  assert.equal(isBlockedName('sh1thead'), true);
  assert.equal(isBlockedName('Forevr+ Official'), true);
  assert.equal(isBlockedName('admin'), true);
  assert.equal(isBlockedName('Priya'), false);
  assert.equal(isBlockedName('Scunthorpe Sam'), false);
  assert.equal(isBlockedName('Dickens fan'), false);
  assert.equal(isBlockedName('Cassandra'), false);
});

test('bucketFor caps slow runs into the last bucket', () => {
  assert.equal(bucketFor(0), 0);
  assert.equal(bucketFor(41_999), 41);
  assert.equal(bucketFor(10 * 60 * 60 * 1000), BUCKET_CAP);
});

test('fasterThanShare counts players strictly slower', () => {
  const buckets = [ { sec: 30, n: 1 }, { sec: 60, n: 2 }, { sec: 90, n: 7 } ];
  // 60s run: 7 slower out of 10 total (own run not yet included)
  assert.equal(fasterThanShare(buckets, 60_500), 0.7);
  assert.equal(fasterThanShare(buckets, 10_000), 1);
  assert.equal(fasterThanShare(buckets, 120_000), 0);
  assert.equal(fasterThanShare([], 50_000), null);
});

test('dayKey is a UTC date string', () => {
  assert.equal(dayKey(Date.UTC(2026, 11, 12, 23, 59)), '2026-12-12');
  assert.equal(dayKey(Date.UTC(2026, 11, 13, 0, 1)), '2026-12-13');
});
