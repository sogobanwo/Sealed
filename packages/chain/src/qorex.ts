import type { NetworkConfig } from './config.ts';
import { encodeMsgSend, MSG_SEND_TYPE_URL, toBase64 } from './proto.ts';
import { WalletError, type SealResult, type Wallet, type WalletAccount } from './wallet.ts';

/**
 * The QoreX native-lane provider, as documented in the QoreX dApp integration guide:
 *   window.qorex.native.enable(chainId)
 *   window.qorex.native.getKey(chainId)        → { bech32Address, algo }
 *   window.qorex.native.signAndBroadcast({ chainId, messages, memo, gasLimit })
 *                                               → { txHash, code, height?, shield }
 * Every native transfer is signed twice by QoreX: classical + ML-DSA-87.
 */
export interface QorexNative {
  enable(chainId: string): Promise<void>;
  getKey(chainId: string): Promise<{ bech32Address: string; algo?: string; name?: string }>;
  signAndBroadcast(req: {
    chainId: string;
    messages: { typeUrl: string; value: string | number[] | Uint8Array }[];
    memo?: string;
    gasLimit?: number;
  }): Promise<{ txHash: string; code: number; height?: number | string; shield?: string; rawLog?: string }>;
  capabilities?: string[] | Record<string, unknown>;
}

interface QorexWindow {
  qorex?: { native?: QorexNative };
}

export function getQorex(): QorexNative | undefined {
  return (globalThis as unknown as QorexWindow).qorex?.native;
}

/** Wallets can inject after the page loads; wait briefly before declaring it missing. */
export async function waitForQorex(timeoutMs = 1500): Promise<QorexNative | undefined> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const q = getQorex();
    if (q) return q;
    await new Promise((r) => setTimeout(r, 100));
  }
  return getQorex();
}

function mapError(e: unknown): WalletError {
  const err = e as { code?: number; message?: string; reason?: string; data?: { reason?: string } };
  const code = typeof err?.code === 'number' ? err.code : undefined;
  const reason = err?.reason ?? err?.data?.reason ?? '';
  const msg = err?.message ?? String(e);
  if (code === 4001) return new WalletError('rejected', 'You cancelled in QoreX. Nothing was sent.', code);
  if (code === 4100 && /pqc/i.test(reason + msg))
    return new WalletError('no_pqc_key', 'This QoreX account has no post-quantum key yet. Open QoreX and set up ML-DSA for it, then try again.', code);
  if (code === 4100) return new WalletError('rejected', 'QoreX did not allow this request. Unlock the wallet and approve this site.', code);
  if (code === 4902) return new WalletError('wrong_network', 'QoreX is on a different network. In QoreX, switch to testnet (diana) and try again.', code);
  if (code === 4200) return new WalletError('unsupported', 'This version of QoreX does not support that request. Update QoreX and try again.', code);
  if (/insufficient|funds/i.test(msg)) return new WalletError('broadcast_failed', 'Not enough test QOR to pay the fee. Get free test QOR from the faucet.', code);
  return new WalletError('unknown', msg || 'QoreX returned an unexpected error.', code);
}

export class QorexWallet implements Wallet {
  readonly kind = 'qorex' as const;
  readonly label = 'QoreX';
  private readonly cfg: NetworkConfig;
  private readonly provider: QorexNative;

  constructor(cfg: NetworkConfig, provider: QorexNative) {
    this.cfg = cfg;
    this.provider = provider;
  }

  static async detect(cfg: NetworkConfig): Promise<QorexWallet | null> {
    const p = await waitForQorex();
    return p ? new QorexWallet(cfg, p) : null;
  }

  async connect(): Promise<WalletAccount> {
    try {
      await this.provider.enable(this.cfg.chainId);
      const key = await this.provider.getKey(this.cfg.chainId);
      if (!key?.bech32Address) throw new WalletError('unknown', 'QoreX did not return an address.');
      return { address: key.bech32Address, algo: key.algo };
    } catch (e) {
      throw e instanceof WalletError ? e : mapError(e);
    }
  }

  async seal(account: WalletAccount, memo: string): Promise<SealResult> {
    const value = encodeMsgSend(account.address, account.address, [{ denom: this.cfg.denom, amount: this.cfg.sealAmount }]);
    let res: Awaited<ReturnType<QorexNative['signAndBroadcast']>>;
    try {
      res = await this.provider.signAndBroadcast({
        chainId: this.cfg.chainId,
        messages: [{ typeUrl: MSG_SEND_TYPE_URL, value: toBase64(value) }],
        memo,
        gasLimit: this.cfg.gasLimit,
      });
    } catch (e) {
      throw mapError(e);
    }
    if (!res?.txHash) throw new WalletError('broadcast_failed', 'QoreX did not return a transaction id.');
    if (res.code !== 0) {
      throw new WalletError('broadcast_failed', `QoreChain rejected the transaction (code ${res.code}). ${res.rawLog ?? ''}`.trim(), res.code);
    }
    return {
      txHash: res.txHash.toUpperCase(),
      height: res.height === undefined ? undefined : Number(res.height),
      shield: res.shield,
    };
  }
}
