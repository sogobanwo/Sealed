import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  demoHash, encodeDeploy, encodeSeal, explorerTxUrl, isDemoHash, lookupTx, MAINNET, QorexEvmWallet, readDemoTx, readSeal, TESTNET, WalletError,
  type Eip1193, type NetworkConfig,
} from '../src/index.ts';
import { REGISTRY_BYTECODE, SEL_GET_SEAL, SEL_REQUIRE_PQC, SEL_SEAL, TOPIC_SEALED } from '../src/registry.generated.ts';

const FP = 'ab'.repeat(32);
const SELLER = '0x5e11e200000000000000000000000000000a11ce';
const REGISTRY = '0x00000000000000000000000000000000005ea1ed';
const cfg: NetworkConfig = { ...TESTNET, registry: REGISTRY };
const word = (hex: string) => hex.replace(/^0x/, '').padStart(64, '0');

test('selectors and event topic match the compiled contract', () => {
  // reference values from `cast sig` / `cast keccak`
  assert.equal(SEL_SEAL, '0x6c6bc637');
  assert.equal(SEL_GET_SEAL, '0x8806b144');
  assert.equal(SEL_REQUIRE_PQC, '0xeb71be14');
  assert.equal(TOPIC_SEALED, '0x2755a26eda7373d9b68c04df50fd9c27c651b61bb99dec400dfc65471bdbe93f');
});

test('seal calldata matches cast calldata', () => {
  assert.equal(
    encodeSeal({ fingerprint: FP, total: 9_850_000 }),
    '0x6c6bc637' + FP + '0000000000000000000000000000000000000000000000000000000000964c90',
  );
  assert.throws(() => encodeSeal({ fingerprint: 'xyz', total: 1 }), /64 hex/);
  assert.throws(() => encodeSeal({ fingerprint: FP, total: 1.5 }), /whole number/);
  assert.equal(encodeDeploy(true), REGISTRY_BYTECODE + word('1'));
});

function mockProvider(handlers: Record<string, (params?: unknown[]) => unknown> = {}) {
  const calls: { method: string; params?: unknown[] }[] = [];
  const defaults: Record<string, () => unknown> = {
    eth_requestAccounts: () => [SELLER.toUpperCase().replace('0X', '0x')],
    eth_chainId: () => '0x2648',
    eth_sendTransaction: () => '0xABC',
  };
  const p: Eip1193 = {
    request: async ({ method, params }) => {
      calls.push({ method, params });
      const h = handlers[method] ?? defaults[method];
      if (!h) throw Object.assign(new Error('unsupported'), { code: 4200 });
      return h(params);
    },
  };
  return { p, calls };
}

test('QoreX wallet: connect checks the chain and seal calls the registry', async () => {
  const { p, calls } = mockProvider();
  const w = new QorexEvmWallet(cfg, p);
  const acct = await w.connect();
  assert.equal(acct.address, SELLER);
  assert.deepEqual(await w.seal(acct, { fingerprint: FP, total: 9_850_000 }), { txHash: '0xabc' });
  const send = calls.find((c) => c.method === 'eth_sendTransaction')!;
  assert.deepEqual(send.params, [{ from: SELLER, value: '0x0', to: REGISTRY, data: encodeSeal({ fingerprint: FP, total: 9_850_000 }) }]);
});

test('QoreX wallet: wrong network, missing registry and errors become plain language', async () => {
  await assert.rejects(new QorexEvmWallet(cfg, mockProvider({ eth_chainId: () => '0x2649' }).p).connect(), (e: WalletError) => e.kind === 'wrong_network');
  await assert.rejects(new QorexEvmWallet(TESTNET, mockProvider().p).seal({ address: SELLER }, { fingerprint: FP, total: 1 }), (e: WalletError) => e.kind === 'no_registry');
  const fail = (err: object) =>
    new QorexEvmWallet(cfg, mockProvider({ eth_sendTransaction: () => { throw Object.assign(new Error('x'), err); } }).p).seal({ address: SELLER }, { fingerprint: FP, total: 1 });
  await assert.rejects(fail({ code: 4001 }), (e: WalletError) => e.kind === 'rejected' && /Nothing was sent/.test(e.message));
  await assert.rejects(fail({ code: -32603, message: 'execution reverted', data: '0x1443bd08' + word(SELLER) }), (e: WalletError) => e.kind === 'no_pqc_key');
  await assert.rejects(fail({ code: -32000, message: 'pqc: no evm authorisation window' }), (e: WalletError) => e.kind === 'no_pqc_key');
  await assert.rejects(fail({ code: -32603, message: 'execution reverted', data: '0xf90bb513' + FP }), (e: WalletError) => /already sealed/.test(e.message));
  await assert.rejects(fail({ code: 4902 }), (e: WalletError) => e.kind === 'wrong_network');
  // QoreX's documented 4100 causes: missing PQC key (reason field) and a coin-118 account (message text)
  await assert.rejects(fail({ code: 4100, message: 'Not authorised', reason: 'pqc-key-missing' }), (e: WalletError) => e.kind === 'no_pqc_key');
  const coin118 = "QoreX: this account uses the QoreChain (coin 118) key and cannot send on QoreChain's EVM lane";
  await assert.rejects(fail({ code: 4100, message: coin118 }), (e: WalletError) => e.kind === 'rejected' && e.message.includes(coin118) && /coin 60/.test(e.message));
});

const HASH = '0x' + 'cd'.repeat(32);

/** A JSON-RPC node that knows one receipt. */
function mockRpc(receipt: unknown, requirePqc = true) {
  return (async (_url: string, init: RequestInit) => {
    const { method, params } = JSON.parse(String(init.body)) as { method: string; params: unknown[] };
    let result: unknown = null;
    if (method === 'eth_getTransactionReceipt') result = params[0] === HASH ? receipt : null;
    if (method === 'eth_call') result = '0x' + word(requirePqc ? '1' : '0');
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }), { status: 200 });
  }) as typeof fetch;
}

const sealedLog = (address = REGISTRY, proven = false) => ({
  address,
  topics: [TOPIC_SEALED, '0x' + FP, '0x' + word(SELLER)],
  data: '0x' + word((9_850_000).toString(16)) + word(proven ? '1' : '0'),
});
const receiptWith = (over: object = {}) => ({ transactionHash: HASH, status: '0x1', blockNumber: '0x2a', from: SELLER, to: REGISTRY, contractAddress: null, logs: [sealedLog()], ...over });

test('readSeal: decodes the Sealed event from the registry', async () => {
  assert.deepEqual(await readSeal(cfg, HASH, mockRpc(receiptWith())), {
    hash: HASH, height: 42, signer: SELLER, source: cfg.rpc, code: 0, seal: { fp: FP, total: 9_850_000 }, pqc: 'verified',
  });
  // a registry deployed without the PQC requirement: only a proven key counts
  assert.equal((await readSeal(cfg, HASH, mockRpc(receiptWith(), false)))?.pqc, 'unknown');
  assert.equal((await readSeal(cfg, HASH, mockRpc(receiptWith({ logs: [sealedLog(REGISTRY, true)] }), false)))?.pqc, 'verified');
});

test('readSeal: look-alike events, failed and unknown transactions', async () => {
  assert.equal(await readSeal(cfg, HASH, mockRpc(receiptWith({ logs: [sealedLog('0x' + '9'.repeat(40))] }))), null, 'event from another contract is ignored');
  assert.equal((await readSeal(cfg, HASH, mockRpc(receiptWith({ status: '0x0', logs: [] }))))?.code, 1);
  assert.equal(await readSeal(cfg, '0x' + 'ee'.repeat(32), mockRpc(receiptWith())), null);
  assert.equal(await readSeal(cfg, 'not-a-hash', mockRpc(receiptWith())), null);
  await assert.rejects(readSeal(TESTNET, HASH, mockRpc(receiptWith())), /no registry/);
  const down = (async () => { throw new TypeError('fetch failed'); }) as typeof fetch;
  await assert.rejects(readSeal(cfg, HASH, down), /Could not reach QoreChain/);
});

test('explorer links open on the configured network', () => {
  assert.equal(explorerTxUrl(TESTNET, HASH), `https://explore.qore.network/tx/${HASH}?network=testnet`);
  assert.equal(explorerTxUrl(MAINNET, HASH), `https://explore.qore.network/tx/${HASH}?network=mainnet`);
});

test('demo seals travel inside their id', async () => {
  const h = demoHash({ fingerprint: FP, total: 9_850_000 }, SELLER);
  assert.ok(isDemoHash(h));
  assert.ok(!isDemoHash(HASH));
  assert.ok(h.length <= 128, 'fits the verify-link hash limit');
  assert.deepEqual(readDemoTx(h), { hash: h, code: 0, seal: { fp: FP, total: 9_850_000 }, signer: SELLER, pqc: 'verified', source: 'demo' });
  assert.deepEqual(await lookupTx(cfg, h), readDemoTx(h));
  assert.equal(readDemoTx('DEMO-broken'), null);
});
