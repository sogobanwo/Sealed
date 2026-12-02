import { DemoWallet, QorexEvmWallet, WalletError, type Wallet } from '@sealed/chain';
import type { AppConfig } from './config.ts';
import { getState, setState } from './store.ts';

export async function getQorex(cfg: AppConfig): Promise<QorexEvmWallet> {
  const q = await QorexEvmWallet.detect(cfg.network);
  if (!q) {
    throw new WalletError(
      'not_installed',
      'QoreX was not found in this browser. Install the QoreX extension, or open this page in the QoreX app’s browser. You can also switch to demo mode in Settings.',
    );
  }
  return q;
}

export async function getWallet(cfg: AppConfig): Promise<Wallet> {
  if (getState().walletMode === 'demo') return new DemoWallet();
  return getQorex(cfg);
}

export async function connectWallet(cfg: AppConfig): Promise<{ address: string; kind: 'qorex' | 'demo' }> {
  const w = await getWallet(cfg);
  const acct = await w.connect();
  const account = { address: acct.address, kind: w.kind };
  setState({ account });
  return account;
}

export function disconnectWallet(): void {
  setState({ account: undefined });
}
