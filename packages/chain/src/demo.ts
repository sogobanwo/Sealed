import type { ChainTx } from '@sealed/core';
import type { NetworkConfig } from './config.ts';
import type { SealResult, Wallet, WalletAccount } from './wallet.ts';

/**
 * Demo mode, for trying Sealed without the QoreX wallet. Nothing touches
 * QoreChain: the "transaction" is kept by the Sealed server when one is
 * running (so a phone can verify a receipt sealed on a laptop), and in this
 * browser's storage otherwise. Demo hashes start with DEMO so they can never
 * be confused with real ones, and every screen labels them.
 */
export const DEMO_PREFIX = 'DEMO';
const LEDGER_KEY = 'sealed.demo.ledger.v1';

export function isDemoHash(hash: string): boolean {
  return hash.toUpperCase().startsWith(DEMO_PREFIX);
}

function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function readLocal(): Record<string, ChainTx> {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(LEDGER_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function writeLocal(tx: ChainTx): void {
  try {
    const all = readLocal();
    all[tx.hash] = tx;
    globalThis.localStorage?.setItem(LEDGER_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable: server copy still works */
  }
}

export class DemoWallet implements Wallet {
  readonly kind = 'demo' as const;
  readonly label = 'Demo wallet';
  private readonly cfg: NetworkConfig;
  private readonly api: string;
  constructor(cfg: NetworkConfig, apiBase = '') {
    this.cfg = cfg;
    this.api = apiBase;
  }

  async connect(): Promise<WalletAccount> {
    const key = 'sealed.demo.address';
    let addr = globalThis.localStorage?.getItem(key);
    if (!addr) {
      addr = `qor1demo${randomHex(16).toLowerCase()}`;
      globalThis.localStorage?.setItem(key, addr);
    }
    return { address: addr, algo: 'demo' };
  }

  async seal(account: WalletAccount, memo: string): Promise<SealResult> {
    await new Promise((r) => setTimeout(r, 900));
    const tx: ChainTx = {
      hash: DEMO_PREFIX + randomHex(30),
      code: 0,
      height: Math.floor(Date.now() / 1000) - 1_790_000_000,
      memo,
      signer: account.address,
      pqc: 'verified',
      time: new Date().toISOString(),
      source: 'demo',
    };
    writeLocal(tx);
    try {
      await fetch(`${this.api}/api/demo/txs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tx) });
    } catch {
      /* no server: local copy only */
    }
    void this.cfg;
    return { txHash: tx.hash, height: tx.height, shield: 'demo' };
  }
}

export async function fetchDemoTx(hash: string, apiBase = ''): Promise<ChainTx | null> {
  const h = hash.toUpperCase();
  try {
    const res = await fetch(`${apiBase}/api/demo/txs/${encodeURIComponent(h)}`);
    if (res.ok) return (await res.json()) as ChainTx;
  } catch {
    /* fall through to local */
  }
  return readLocal()[h] ?? null;
}
