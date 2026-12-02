import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeQr, qrSvg } from '../src/index.ts';

test('picks the smallest version that fits', () => {
  assert.equal(encodeQr('hello', 'M').version, 1);
  assert.equal(encodeQr('x'.repeat(14), 'M').version, 1);
  assert.equal(encodeQr('x'.repeat(15), 'M').version, 2);
  assert.equal(encodeQr('x'.repeat(500), 'M').version, 17); // byte capacity at M: v16 = 450, v17 = 504
});

test('finder patterns sit in three corners', () => {
  const q = encodeQr('https://sealed.example/#/v/abc.DEF123', 'M');
  const ring = (x: number, y: number) => [0, 6].every((d) => q.modules[y][x + d] && q.modules[y + d][x]);
  assert.ok(ring(0, 0));
  assert.ok(ring(q.size - 7, 0));
  assert.ok(ring(0, q.size - 7));
  assert.equal(q.modules[q.size - 8][8], true, 'dark module');
});

test('svg output is self-contained', () => {
  const svg = qrSvg('hi');
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 29 29"/);
});

test('rejects text that cannot fit', () => {
  assert.throws(() => encodeQr('x'.repeat(4000), 'M'), /too long/);
});
