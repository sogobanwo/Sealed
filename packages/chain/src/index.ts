import type { ChainTx } from '@sealed/core';
import type { NetworkConfig } from './config.ts';
import { isDemoHash, readDemoTx } from './demo.ts';
import { readSeal } from './evm.ts';

export * from './config.ts';
export * from './wallet.ts';
export * from './evm.ts';
export * from './demo.ts';

/** One entry point for the verify page: demo ids decode locally, real ones are read from QoreChain. */
export async function lookupTx(cfg: NetworkConfig, hash: string, fetchImpl?: typeof fetch): Promise<ChainTx | null> {
  if (isDemoHash(hash)) return readDemoTx(hash);
  return readSeal(cfg, hash, fetchImpl);
}
