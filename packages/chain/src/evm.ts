import type { ChainTx } from '@sealed/core';
import { isAddress, type NetworkConfig } from './config.ts';
import { ERR_ALREADY_SEALED, ERR_NO_PQC_KEY, REGISTRY_BYTECODE, SEL_PQC_KEY, SEL_REQUIRE_PQC, SEL_SEAL, TOPIC_SEALED } from './registry.generated.ts';
import { WalletError, type SealInput, type SealResult, type Wallet, type WalletAccount } from './wallet.ts';

/**
 * Everything Sealed does on QoreChain's EVM lane:
 *   - write: QoreX's EIP-1193 provider sends SealedRegistry.seal(fingerprint, total)
 *   - read:  the public JSON-RPC returns the transaction receipt and its Sealed event
 * ABI encoding is done by hand (two static arguments), so no web3 library is needed.
 */

// ---------- ABI ----------

const strip = (h: string) => h.replace(/^0x/, '').toLowerCase();
const word = (hex: string) => strip(hex).padStart(64, '0');

export function encodeSeal(input: SealInput): string {
  if (!/^[0-9a-f]{64}$/.test(input.fingerprint)) throw new Error('fingerprint must be 64 hex chars');
  if (!Number.isSafeInteger(input.total) || input.total < 0) throw new Error('total must be a whole number of kobo');
  return `${SEL_SEAL}${word(input.fingerprint)}${word(input.total.toString(16))}`;
}

export function encodeDeploy(requirePqc: boolean): string {
  return `${REGISTRY_BYTECODE}${word(requirePqc ? '1' : '0')}`;
}

export function encodeAddressCall(selector: string, address: string): string {
  return `${selector}${word(address)}`;
}

// ---------- JSON-RPC ----------

export class TxLookupError extends Error {}

export async function rpc<T>(url: string, method: string, params: unknown[], fetchImpl: typeof fetch = fetch): Promise<T> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
  } catch {
    throw new TxLookupError('Could not reach QoreChain. Check your connection and try again.');
  }
  const body = (await res.json().catch(() => null)) as { result?: T; error?: { message?: string } } | null;
  if (!res.ok || !body) throw new TxLookupError(`QoreChain returned an error (${res.status}).`);
  if (body.error) throw new TxLookupError(`QoreChain: ${body.error.message ?? 'request failed'}`);
  return body.result as T;
}

interface RawLog { address: string; topics: string[]; data: string }
interface RawReceipt { transactionHash: string; status: string; blockNumber: string; from: string; to: string | null; contractAddress: string | null; logs: RawLog[] }

export function getReceipt(cfg: NetworkConfig, hash: string, fetchImpl?: typeof fetch): Promise<RawReceipt | null> {
  return rpc<RawReceipt | null>(cfg.rpc, 'eth_getTransactionReceipt', [hash], fetchImpl);
}

async function requiresPqc(cfg: NetworkConfig, fetchImpl?: typeof fetch): Promise<boolean> {
  const out = await rpc<string>(cfg.rpc, 'eth_call', [{ to: cfg.registry, data: SEL_REQUIRE_PQC }, 'latest'], fetchImpl);
  return /^0x0*1$/.test(out);
}

/** Does this account have a post-quantum key on QoreChain? Read through the registry's pqcKey(). */
export async function pqcKeyStatus(cfg: NetworkConfig, address: string, fetchImpl?: typeof fetch): Promise<{ registered: boolean; proven: boolean }> {
  const out = strip(await rpc<string>(cfg.rpc, 'eth_call', [{ to: cfg.registry, data: encodeAddressCall(SEL_PQC_KEY, address) }, 'latest'], fetchImpl));
  return { registered: /1$/.test(out.slice(0, 64)), proven: /1$/.test(out.slice(64, 128)) };
}

/**
 * Read a seal back from its transaction. Only a Sealed event emitted by the configured
 * registry counts: any other contract could emit a look-alike event.
 */
export async function readSeal(cfg: NetworkConfig, hash: string, fetchImpl?: typeof fetch): Promise<ChainTx | null> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) return null;
  if (!isAddress(cfg.registry)) throw new TxLookupError('Sealed is not set up yet: no registry contract is configured.');
  const r = await getReceipt(cfg, hash, fetchImpl);
  if (!r) return null;
  const base = { hash: r.transactionHash.toLowerCase(), height: parseInt(r.blockNumber, 16), signer: r.from.toLowerCase(), source: cfg.rpc };
  if (r.status !== '0x1') return { ...base, code: 1, seal: null, pqc: 'unknown' };
  const log = r.logs.find((l) => l.address.toLowerCase() === cfg.registry.toLowerCase() && l.topics[0]?.toLowerCase() === TOPIC_SEALED);
  if (!log) return null;
  const data = strip(log.data);
  const pqcProven = /1$/.test(data.slice(64, 128));
  const pqc = pqcProven || (await requiresPqc(cfg, fetchImpl)) ? 'verified' : 'unknown';
  return {
    ...base,
    code: 0,
    seal: { fp: strip(log.topics[1]), total: parseInt(data.slice(0, 64), 16) },
    signer: `0x${strip(log.topics[2]).slice(24)}`,
    pqc,
  };
}

// ---------- QoreX (EIP-1193 over EIP-6963) ----------

export interface Eip1193 {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

const QOREX_RDNS = 'network.qore.qorex';

/** QoreX announces itself over EIP-6963 and never touches window.ethereum, so ask for it by rdns. */
export async function findQorexEvm(timeoutMs = 1500): Promise<Eip1193 | undefined> {
  const g = globalThis as unknown as { qorex?: { evm?: Eip1193 }; addEventListener?: Window['addEventListener']; dispatchEvent?: Window['dispatchEvent'] };
  let found: Eip1193 | undefined = g.qorex?.evm;
  if (found || !g.addEventListener || !g.dispatchEvent) return found;
  const on = (e: Event) => {
    const d = (e as CustomEvent<{ info?: { rdns?: string }; provider?: Eip1193 }>).detail;
    if (d?.info?.rdns === QOREX_RDNS && d.provider) found = d.provider;
  };
  g.addEventListener('eip6963:announceProvider', on);
  const start = Date.now();
  try {
    while (!found && Date.now() - start < timeoutMs) {
      g.dispatchEvent(new Event('eip6963:requestProvider'));
      await new Promise((r) => setTimeout(r, 150));
      found ??= g.qorex?.evm;
    }
  } finally {
    globalThis.removeEventListener?.('eip6963:announceProvider', on);
  }
  return found;
}

export function mapError(e: unknown): WalletError {
  const err = e as { code?: number; message?: string; reason?: string; data?: unknown };
  const code = typeof err?.code === 'number' ? err.code : undefined;
  // QoreX puts its specific cause in `reason` (e.g. pqc-key-missing); the chain's refusals arrive as message text.
  const said = err?.message?.trim() ?? '';
  const text = `${said || String(e)} ${err?.reason ?? ''} ${typeof err?.data === 'string' ? err.data : JSON.stringify(err?.data ?? '')}`;
  if (code === 4001) return new WalletError('rejected', 'You cancelled in QoreX. Nothing was sent.', code);
  if (text.includes(strip(ERR_NO_PQC_KEY)) || /pqc|ml-dsa|authori[sz]ation window/i.test(text))
    return new WalletError('no_pqc_key', 'This QoreX account has no post-quantum key on QoreChain yet. In QoreX, send one small transfer from this account (that registers its ML-DSA-87 key), then try again.', code);
  if (text.includes(strip(ERR_ALREADY_SEALED))) return new WalletError('broadcast_failed', 'This exact receipt is already sealed.', code);
  if (code === 4100) {
    const hint = 'QoreX refused this account. Use an account imported from MetaMask (QoreX → Your accounts → "Add an Ethereum account (coin 60)"), unlock QoreX and approve this site.';
    return new WalletError('rejected', said ? `${hint} QoreX said: "${said}"` : hint, code);
  }
  if (code === 4902) return new WalletError('wrong_network', 'QoreX is on a different network. In QoreX, switch to testnet (diana) and try again.', code);
  if (code === 4200) return new WalletError('unsupported', 'This version of QoreX does not support that request. Update QoreX and try again.', code);
  if (/insufficient|funds/i.test(text)) return new WalletError('broadcast_failed', 'Not enough test QOR to pay the fee. Get free test QOR from the faucet.', code);
  return new WalletError('unknown', err?.message || 'QoreX returned an unexpected error.', code);
}

export class QorexEvmWallet implements Wallet {
  readonly kind = 'qorex' as const;
  readonly label = 'QoreX';
  private readonly cfg: NetworkConfig;
  private readonly provider: Eip1193;

  constructor(cfg: NetworkConfig, provider: Eip1193) {
    this.cfg = cfg;
    this.provider = provider;
  }

  static async detect(cfg: NetworkConfig): Promise<QorexEvmWallet | null> {
    const p = await findQorexEvm();
    return p ? new QorexEvmWallet(cfg, p) : null;
  }

  private async call<T>(method: string, params?: unknown[]): Promise<T> {
    try {
      return (await this.provider.request({ method, params })) as T;
    } catch (e) {
      throw mapError(e);
    }
  }

  async connect(): Promise<WalletAccount> {
    const accounts = await this.call<string[]>('eth_requestAccounts');
    if (!accounts?.[0]) throw new WalletError('unknown', 'QoreX did not return an account.');
    const chain = parseInt(await this.call<string>('eth_chainId'), 16);
    if (chain !== this.cfg.evmChainId) {
      throw new WalletError('wrong_network', `QoreX is on chain ${chain}, Sealed needs ${this.cfg.evmChainId}. In QoreX, switch to testnet (diana).`);
    }
    return { address: accounts[0].toLowerCase() };
  }

  private async send(account: WalletAccount, tx: { to?: string; data: string }): Promise<string> {
    const hash = await this.call<string>('eth_sendTransaction', [{ from: account.address, value: '0x0', ...tx }]);
    if (!hash) throw new WalletError('broadcast_failed', 'QoreX did not return a transaction id.');
    return hash.toLowerCase();
  }

  async seal(account: WalletAccount, input: SealInput): Promise<SealResult> {
    if (!isAddress(this.cfg.registry)) {
      throw new WalletError('no_registry', 'No Sealed contract is set for this network. Deploy it first (Settings → Network → Deploy contract).');
    }
    return { txHash: await this.send(account, { to: this.cfg.registry, data: encodeSeal(input) }) };
  }

  /** Deploy SealedRegistry from the connected account. Resolves with the transaction hash. */
  async deployRegistry(account: WalletAccount, requirePqc: boolean): Promise<string> {
    return this.send(account, { data: encodeDeploy(requirePqc) });
  }
}

/** Poll for a receipt (used after deploying). */
export async function waitForReceipt(cfg: NetworkConfig, hash: string, timeoutMs = 90_000, fetchImpl?: typeof fetch): Promise<RawReceipt | null> {
  const start = Date.now();
  let delay = 1500;
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await getReceipt(cfg, hash, fetchImpl);
      if (r) return r;
    } catch {
      /* node briefly unreachable: keep trying */
    }
    await new Promise((res) => setTimeout(res, delay));
    delay = Math.min(delay * 1.5, 5000);
  }
  return null;
}
