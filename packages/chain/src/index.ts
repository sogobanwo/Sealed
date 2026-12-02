import type { ChainTx } from '@sealed/core';
import type { NetworkConfig } from './config.ts';
import { fetchDemoTx, isDemoHash } from './demo.ts';
import { fetchTx } from './rest.ts';

export * from './config.ts';
export * from './proto.ts';
export * from './wallet.ts';
export * from './qorex.ts';
export * from './rest.ts';
export * from './demo.ts';

export interface LookupOptions {
  /** Base URL of the Sealed server (for the REST proxy and demo ledger). "" = same origin. */
  apiBase?: string;
  /** Read QoreChain through the Sealed server's proxy (avoids CORS) instead of directly. */
  useProxy?: boolean;
  fetchImpl?: typeof fetch;
}

/** One entry point for the verify page: demo hashes go to the demo ledger, real ones to QoreChain. */
export async function lookupTx(cfg: NetworkConfig, hash: string, opts: LookupOptions = {}): Promise<ChainTx | null> {
  if (isDemoHash(hash)) return fetchDemoTx(hash, opts.apiBase ?? '');
  const rest = opts.useProxy ? `${opts.apiBase ?? ''}/api/qore` : cfg.rest;
  return fetchTx(rest, hash, opts.fetchImpl);
}
