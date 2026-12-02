import type { ChainTx } from '@sealed/core';
import type { SealInput, SealResult, Wallet, WalletAccount } from './wallet.ts';

/**
 * Demo mode, for trying Sealed without the QoreX wallet. Nothing touches
 * QoreChain. The demo "transaction id" carries the seal itself:
 *   DEMO-<fingerprint>-<total base36>-<address without 0x>
 * so a phone can check a demo receipt sealed on a laptop with no server.
 * Anyone could make one, which is why every screen labels demo receipts.
 */
export const DEMO_PREFIX = 'DEMO';

export function isDemoHash(hash: string): boolean {
  return hash.toUpperCase().startsWith(DEMO_PREFIX);
}

function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function demoHash(input: SealInput, address: string): string {
  return `${DEMO_PREFIX}-${input.fingerprint}-${input.total.toString(36)}-${address.replace(/^0x/, '')}`;
}

export function readDemoTx(hash: string): ChainTx | null {
  const m = hash.match(/^DEMO-([0-9a-f]{64})-([0-9a-z]{1,11})-([0-9a-f]{40})$/i);
  if (!m) return null;
  return {
    hash,
    code: 0,
    seal: { fp: m[1].toLowerCase(), total: parseInt(m[2], 36) },
    signer: `0x${m[3].toLowerCase()}`,
    pqc: 'verified',
    source: 'demo',
  };
}

export class DemoWallet implements Wallet {
  readonly kind = 'demo' as const;
  readonly label = 'Demo wallet';

  async connect(): Promise<WalletAccount> {
    const key = 'sealed.demo.address';
    let addr = globalThis.localStorage?.getItem(key);
    if (!addr || !/^0x[0-9a-f]{40}$/.test(addr)) {
      addr = `0x${randomHex(20)}`;
      globalThis.localStorage?.setItem(key, addr);
    }
    return { address: addr };
  }

  async seal(account: WalletAccount, input: SealInput): Promise<SealResult> {
    await new Promise((r) => setTimeout(r, 900));
    return { txHash: demoHash(input, account.address) };
  }
}
