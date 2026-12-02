import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeMsgSend, fetchTx, normaliseTx, pqcStatusFromEvents, QorexWallet, TESTNET, WalletError, isDemoHash, type QorexNative } from '../src/index.ts';

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

test('MsgSend protobuf matches the reference encoding', () => {
  // from "a", to "b", amount [{ denom: "uqor", amount: "1000" }]
  assert.equal(hex(encodeMsgSend('a', 'b', [{ denom: 'uqor', amount: '1000' }])), '0a0161120162' + '1a0c' + '0a0475716f72' + '120431303030');
  // long addresses need multi-byte varints only above 127 bytes; check a real-length address stays single-byte
  const addr = 'qor1x9q8w7e6r5t4y3u2i1o0p8k2fz4ndl3n';
  const bytes = encodeMsgSend(addr, addr, [{ denom: 'uqor', amount: '1000' }]);
  assert.equal(bytes[0], 0x0a);
  assert.equal(bytes[1], addr.length);
});

function mockProvider(overrides: Partial<QorexNative> = {}) {
  const calls: unknown[] = [];
  const p: QorexNative = {
    enable: async (chainId) => { calls.push(['enable', chainId]); },
    getKey: async () => ({ bech32Address: 'qor1sellerxxxxxxxxxxxxxxx', algo: 'secp256k1' }),
    signAndBroadcast: async (req) => { calls.push(['sign', req]); return { txHash: 'ab12cd34ef56ab12cd34ef56', code: 0, height: '42', shield: 'shielded' }; },
    ...overrides,
  };
  return { p, calls };
}

test('QoreX wallet: connect and seal send a self-transfer with the memo', async () => {
  const { p, calls } = mockProvider();
  const w = new QorexWallet(TESTNET, p);
  const acct = await w.connect();
  assert.equal(acct.address, 'qor1sellerxxxxxxxxxxxxxxx');
  const res = await w.seal(acct, 'SEALED1 ' + 'a'.repeat(64) + ' 9850000');
  assert.deepEqual(res, { txHash: 'AB12CD34EF56AB12CD34EF56', height: 42, shield: 'shielded' });
  const [, req] = calls[1] as [string, { chainId: string; memo: string; gasLimit: number; messages: { typeUrl: string; value: string }[] }];
  assert.equal(req.chainId, 'qorechain-diana');
  assert.equal(req.messages[0].typeUrl, '/cosmos.bank.v1beta1.MsgSend');
  assert.equal(hex(Buffer.from(req.messages[0].value, 'base64')), hex(encodeMsgSend(acct.address, acct.address, [{ denom: 'uqor', amount: '1000' }])));
  assert.ok(req.memo.startsWith('SEALED1 '));
});

test('QoreX wallet: errors become plain-language messages', async () => {
  const reject = (code: number, extra: object = {}) => mockProvider({ signAndBroadcast: async () => { throw Object.assign(new Error('x'), { code, ...extra }); } }).p;
  const acct = { address: 'qor1sellerxxxxxxxxxxxxxxx' };
  await assert.rejects(new QorexWallet(TESTNET, reject(4001)).seal(acct, 'm'), (e: WalletError) => e.kind === 'rejected' && /Nothing was sent/.test(e.message));
  await assert.rejects(new QorexWallet(TESTNET, reject(4100, { reason: 'pqc-key-missing' })).seal(acct, 'm'), (e: WalletError) => e.kind === 'no_pqc_key');
  await assert.rejects(new QorexWallet(TESTNET, reject(4902)).seal(acct, 'm'), (e: WalletError) => e.kind === 'wrong_network');
  const failed = mockProvider({ signAndBroadcast: async () => ({ txHash: 'AA', code: 13, rawLog: 'insufficient fee' }) }).p;
  await assert.rejects(new QorexWallet(TESTNET, failed).seal(acct, 'm'), (e: WalletError) => e.kind === 'broadcast_failed');
});

const b64 = (s: string) => Buffer.from(s).toString('base64');
const fixture = {
  tx: { body: { memo: 'SEALED1 ' + 'b'.repeat(64) + ' 100', messages: [{ '@type': '/cosmos.bank.v1beta1.MsgSend', from_address: 'qor1sellerxxxxxxxxxxxxxxx' }] } },
  tx_response: {
    txhash: 'ab12', code: 0, height: '1284553', timestamp: '2026-12-02T18:04:00Z',
    events: [{ type: 'pqc_hybrid_verify', attributes: [{ key: 'status', value: 'verified' }, { key: 'algorithm', value: 'ML-DSA-87' }] }],
  },
};

test('REST: normalise a transaction', () => {
  const tx = normaliseTx(fixture, 'https://rest.test');
  assert.deepEqual(tx, {
    hash: 'AB12', code: 0, height: 1284553, time: '2026-12-02T18:04:00Z', memo: fixture.tx.body.memo,
    signer: 'qor1sellerxxxxxxxxxxxxxxx', pqc: 'verified', source: 'https://rest.test',
  });
});

test('REST: post-quantum status from plain and base64 events', () => {
  assert.equal(pqcStatusFromEvents([{ type: 'pqc_hybrid_verify', attributes: [{ key: b64('status'), value: b64('verified') }] }]), 'verified');
  assert.equal(pqcStatusFromEvents([{ type: 'pqc_hybrid_verify', attributes: [{ key: 'status', value: 'failed' }] }]), 'failed');
  assert.equal(pqcStatusFromEvents([{ type: 'transfer', attributes: [] }]), 'unknown');
});

test('REST: fetchTx handles found, not found and network errors', async () => {
  const ok = (async (url: string) => {
    assert.match(String(url), /\/cosmos\/tx\/v1beta1\/txs\/AB12$/);
    return new Response(JSON.stringify(fixture), { status: 200 });
  }) as typeof fetch;
  assert.equal((await fetchTx('https://rest.test/', 'ab12', ok))?.pqc, 'verified');
  const missing = (async () => new Response(JSON.stringify({ code: 5, message: 'tx not found: AB12' }), { status: 500 })) as typeof fetch;
  assert.equal(await fetchTx('https://rest.test', 'AB12', missing), null);
  const down = (async () => { throw new TypeError('fetch failed'); }) as typeof fetch;
  await assert.rejects(fetchTx('https://rest.test', 'AB12', down), /Could not reach QoreChain/);
});

test('demo hashes are recognisable', () => {
  assert.ok(isDemoHash('DEMO1234'));
  assert.ok(!isDemoHash('AB12CD'));
});
