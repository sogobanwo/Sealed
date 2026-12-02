import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createSealedServer, optionsFromEnv } from '../src/server.ts';

const dir = mkdtempSync(join(tmpdir(), 'sealed-'));
mkdirSync(join(dir, 'web'));
writeFileSync(join(dir, 'web/index.html'), '<!doctype html><title>Sealed</title>');
const upstreamCalls: string[] = [];
const fakeFetch = (async (url: string | URL) => {
  upstreamCalls.push(String(url));
  if (String(url).includes('/txs/AAAA')) return new Response(JSON.stringify({ tx_response: { txhash: 'AAAA' } }), { status: 200 });
  return new Response(JSON.stringify({ code: 5, message: 'tx not found' }), { status: 404 });
}) as typeof fetch;
const server = createSealedServer({ ...optionsFromEnv({}), webDir: join(dir, 'web'), dataDir: join(dir, 'data'), rest: 'https://rest.test', fetchImpl: fakeFetch });
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => server.close());

test('health and config', async () => {
  assert.deepEqual(await (await fetch(`${base}/api/health`)).json(), { ok: true, aiParser: false, proxy: true, chainId: 'qorechain-diana' });
  const cfg = await (await fetch(`${base}/config.js`)).text();
  assert.match(cfg, /"rest":"https:\/\/rest.test"/);
  assert.match(cfg, /"useProxy":true/);
});

test('serves the app and falls back to index.html', async () => {
  const r = await fetch(`${base}/some/deep/link`);
  assert.equal(r.status, 200);
  assert.match(await r.text(), /<title>Sealed/);
  assert.equal((await fetch(`${base}/..%2f..%2fetc/passwd`)).status, 200); // resolved inside webDir → index.html, never outside
});

test('REST proxy only forwards tx lookups', async () => {
  const ok = await fetch(`${base}/api/qore/cosmos/tx/v1beta1/txs/CCCCCCCCCCCCCCCCCCCC`);
  assert.equal(ok.status, 404);
  assert.equal(upstreamCalls.at(-1), 'https://rest.test/cosmos/tx/v1beta1/txs/CCCCCCCCCCCCCCCCCCCC');
  assert.equal((await fetch(`${base}/api/qore/cosmos/bank/v1beta1/balances/x`)).status, 404);
  assert.equal((await fetch(`${base}/api/qore/cosmos/tx/v1beta1/txs/AAAAAAAAAAAAAAAA`, { method: 'POST' })).status, 405);
});

test('demo ledger round trip and validation', async () => {
  const tx = { hash: 'DEMO' + 'A'.repeat(60), code: 0, memo: 'SEALED1 ' + 'a'.repeat(64) + ' 100', signer: 'qor1demoabc', pqc: 'verified', source: 'demo' };
  assert.equal((await fetch(`${base}/api/demo/txs`, { method: 'POST', body: JSON.stringify(tx) })).status, 201);
  const back = await (await fetch(`${base}/api/demo/txs/${tx.hash.toLowerCase()}`)).json();
  assert.equal(back.memo, tx.memo);
  assert.equal((await fetch(`${base}/api/demo/txs`, { method: 'POST', body: JSON.stringify({ ...tx, hash: 'ABCDEF1234567890ABCDEF' }) })).status, 400);
});

test('buyer checks are counted', async () => {
  const h = 'B'.repeat(64);
  await fetch(`${base}/api/checks`, { method: 'POST', body: JSON.stringify({ txHash: h, status: 'verified' }) });
  await fetch(`${base}/api/checks`, { method: 'POST', body: JSON.stringify({ txHash: h, status: 'tampered' }) });
  const c = await (await fetch(`${base}/api/checks?tx=${h}`)).json();
  assert.equal(c[h].verified, 1);
  assert.equal(c[h].tampered, 1);
});

test('parse falls back to the built-in reader without an API key', async () => {
  const r = await (await fetch(`${base}/api/parse`, { method: 'POST', body: JSON.stringify({ text: '2 bags rice 45k each', catalog: [{ id: 'rice', name: 'Rice, 50kg bag', price: 4500000 }] }) })).json();
  assert.equal(r.engine, 'rules');
  assert.equal(r.items[0].q, 2);
  assert.equal(r.items[0].p, 4_500_000);
});

test('rejects oversized bodies and bad emails', async () => {
  assert.equal((await fetch(`${base}/api/parse`, { method: 'POST', body: 'x'.repeat(40_000) })).status, 413);
  assert.equal((await fetch(`${base}/api/subscribe`, { method: 'POST', body: JSON.stringify({ email: 'nope' }) })).status, 400);
  assert.equal((await fetch(`${base}/api/subscribe`, { method: 'POST', body: JSON.stringify({ email: 'ngozi@shop.ng' }) })).status, 201);
});
