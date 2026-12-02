import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVerifyUrl, canonicalJson, decodeReceipt, encodeReceipt, fingerprint, formatNaira,
  formatNairaCompact, parseNaira, parseSaleText, parseVerifyLink, receiptTotal,
  verifyReceipt, assertValidReceipt, type ChainTx, type Receipt,
} from '../src/index.ts';

const receipt: Receipt = {
  v: 1, id: 'SLD-2026-0043', s: 'Mama Ngozi Provisions', a: '0x5e11e200000000000000000000000000000a11ce',
  b: 'Ada Okafor', items: [{ n: 'Rice, 50kg bag', q: 2, p: 4_500_000 }, { n: 'Groundnut oil, 5L', q: 1, p: 850_000 }],
  m: 'transfer', t: 1_796_166_000, c: 'qorechain-diana',
};

async function sealedTx(r: Receipt, over: Partial<ChainTx> = {}): Promise<ChainTx> {
  return { hash: '0xabc123', code: 0, seal: { fp: await fingerprint(r), total: receiptTotal(r) }, signer: r.a, pqc: 'verified', source: 'test', ...over };
}

test('money formatting and parsing', () => {
  assert.equal(formatNaira(9_850_000), '₦98,500');
  assert.equal(formatNaira(135), '₦1.35');
  assert.equal(formatNairaCompact(124_000_000), '₦1.24M');
  assert.equal(parseNaira('45k'), 4_500_000);
  assert.equal(parseNaira('₦8,500'), 850_000);
  assert.equal(parseNaira('8.5k'), 850_000);
  assert.equal(parseNaira('1.2m'), 120_000_000);
  assert.equal(parseNaira('rice'), null);
});

test('totals and validation', () => {
  assert.equal(receiptTotal(receipt), 9_850_000);
  assert.doesNotThrow(() => assertValidReceipt(receipt));
  assert.throws(() => assertValidReceipt({ ...receipt, items: [] }), /no items/);
  assert.throws(() => assertValidReceipt({ ...receipt, items: [{ n: 'x', q: 0, p: 1 }] }), /bad quantity/);
  assert.throws(() => assertValidReceipt({ ...receipt, a: 'qor1x9q8w7e6r5t4y3u2i1o0p8k2f' }), /seller address/);
});

test('canonical JSON ignores key order', async () => {
  const shuffled = JSON.parse(JSON.stringify({ c: receipt.c, items: receipt.items, a: receipt.a, v: 1, t: receipt.t, s: receipt.s, id: receipt.id, m: receipt.m, b: receipt.b }));
  assert.equal(canonicalJson(shuffled), canonicalJson(receipt));
  assert.equal(await fingerprint(shuffled), await fingerprint(receipt));
  assert.match(await fingerprint(receipt), /^[0-9a-f]{64}$/);
});

test('verify link round trip, including unicode', () => {
  const r = { ...receipt, s: 'Mama Ngozi — Ọjà Provisions', b: 'Adaéze' };
  const url = buildVerifyUrl('https://sealed.example/app?x=1#/old', r, 'A1B2C3D4E5F6');
  assert.ok(url.startsWith('https://sealed.example/app/#/v/'));
  const back = parseVerifyLink(url);
  assert.deepEqual(back.receipt, r);
  assert.equal(back.txHash, 'A1B2C3D4E5F6');
  assert.deepEqual(decodeReceipt(encodeReceipt(r)), r);
  assert.ok(url.length < 600, `link should stay short for a small QR (was ${url.length})`);
  assert.throws(() => parseVerifyLink('https://example.com/#/v/garbage'), /not a Sealed|damaged|valid transaction/);
});

test('verify: genuine receipt', async () => {
  const res = await verifyReceipt(receipt, await sealedTx(receipt));
  assert.equal(res.status, 'verified');
  assert.deepEqual(res.checks, { onChain: 'pass', signer: 'pass', pqc: 'pass', contents: 'pass' });
  assert.equal(res.signedTotal, 9_850_000);
});

test('verify: edited amount is caught and the signed total is shown', async () => {
  const tx = await sealedTx(receipt);
  const edited: Receipt = { ...receipt, items: [{ ...receipt.items[0], p: 49_250_000 }, receipt.items[1]] };
  const res = await verifyReceipt(edited, tx);
  assert.equal(res.status, 'tampered');
  assert.equal(res.signedTotal, 9_850_000);
  assert.equal(res.shownTotal, 99_350_000);
  assert.equal(res.checks.contents, 'fail');
});

test('verify: other failure modes', async () => {
  assert.equal((await verifyReceipt(receipt, null)).status, 'not_found');
  assert.equal((await verifyReceipt(receipt, await sealedTx(receipt, { code: 5 }))).status, 'failed_tx');
  assert.equal((await verifyReceipt(receipt, await sealedTx(receipt, { signer: '0x' + '1'.repeat(40) }))).status, 'wrong_signer');
  assert.equal((await verifyReceipt(receipt, await sealedTx(receipt, { signer: receipt.a.toUpperCase().replace('0X', '0x') }))).status, 'verified', 'address case does not matter');
  assert.equal((await verifyReceipt(receipt, await sealedTx(receipt, { seal: null }))).status, 'tampered');
  assert.equal((await verifyReceipt(receipt, await sealedTx(receipt, { pqc: 'unknown' }))).status, 'not_hybrid');
  assert.equal((await verifyReceipt(receipt, await sealedTx(receipt, { pqc: 'failed' }))).status, 'not_hybrid');
});

const catalog = [
  { id: 'rice', name: 'Rice, 50kg bag', price: 4_500_000 },
  { id: 'gnut', name: 'Groundnut oil, 5L', price: 850_000 },
  { id: 'milk', name: 'Evaporated milk', price: 135_000 },
  { id: 'palm', name: 'Palm oil, 4L', price: 900_000 },
];

test('parse: the demo sentence', () => {
  const items = parseSaleText('2 bags rice 45k each, 1 groundnut oil 8500', catalog);
  assert.deepEqual(items.map(({ n, q, p, needsPrice }) => ({ n, q, p, needsPrice })), [
    { n: 'Rice, 50kg bag', q: 2, p: 4_500_000, needsPrice: false },
    { n: 'Groundnut oil, 5L', q: 1, p: 850_000, needsPrice: false },
  ]);
});

test('parse: other ways people write a sale', () => {
  const a = parseSaleText('rice x2 @ 45,000; 3 milk; two palm oil for 18k', catalog);
  assert.deepEqual(a.map((i) => [i.n, i.q, i.p]), [
    ['Rice, 50kg bag', 2, 4_500_000],
    ['Evaporated milk', 3, 135_000],
    ['Palm oil, 4L', 2, 900_000],
  ]);
  const b = parseSaleText('1 yam tuber 2500 and 4 sachet water', catalog);
  assert.deepEqual(b.map((i) => [i.n, i.q, i.p, i.needsPrice]), [
    ['Yam Tuber', 1, 250_000, false],
    ['Water', 4, 0, true],
  ]);
});
