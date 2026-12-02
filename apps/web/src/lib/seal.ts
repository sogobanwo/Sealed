import { assertValidReceipt, buildVerifyUrl, fingerprint, formatReceiptNumber, receiptTotal, type ChainTx, type Receipt } from '@sealed/core';
import { lookupTx, type SealResult } from '@sealed/chain';
import { appBaseUrl } from './config.ts';
import { getConfig } from './app.ts';
import { clearDraft, getState, setState, type SavedReceipt } from './store.ts';
import { connectWallet, getWallet } from './wallet.ts';

export type SealStep = 'connect' | 'approve' | 'broadcast' | 'confirm' | 'done';

export interface SealProgress {
  step: SealStep;
  result?: SealResult;
  tx?: ChainTx | null;
}

export function draftProblems(): string[] {
  const s = getState();
  const out: string[] = [];
  if (!s.shop.name.trim()) out.push('Add your shop name first.');
  if (s.draft.lines.length === 0) out.push('Add at least one item.');
  for (const l of s.draft.lines) if (l.p <= 0) out.push(`Set a price for ${l.n}.`);
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Read the seal back until the chain shows it (or give up quietly after ~45 s). */
export async function waitForTx(hash: string, timeoutMs = 45_000): Promise<ChainTx | null> {
  const cfg = getConfig();
  const start = Date.now();
  let delay = 1200;
  while (Date.now() - start < timeoutMs) {
    try {
      const tx = await lookupTx(cfg.network, hash);
      if (tx) return tx;
    } catch {
      /* node unreachable for a moment: keep trying */
    }
    await sleep(delay);
    delay = Math.min(delay * 1.5, 5000);
  }
  return null;
}

export async function sealDraft(onProgress: (p: SealProgress) => void): Promise<SavedReceipt> {
  const problems = draftProblems();
  if (problems.length) throw new Error(problems[0]);
  const cfg = getConfig();
  const s0 = getState();

  onProgress({ step: 'connect' });
  let account = s0.account;
  // Accounts saved before the move to the EVM contract are bech32 (qor1…): connect again.
  if (!account || account.kind !== s0.walletMode || !account.address.startsWith('0x')) account = await connectWallet(cfg);
  const wallet = await getWallet(cfg);

  const s = getState();
  const receipt: Receipt = {
    v: 1,
    id: formatReceiptNumber(s.seq),
    s: s.shop.name.trim(),
    a: account.address,
    ...(s.draft.buyer.trim() ? { b: s.draft.buyer.trim() } : {}),
    items: s.draft.lines.map((l) => ({ n: l.n.trim(), q: l.q, p: l.p })),
    m: s.draft.paidBy,
    t: Math.floor(Date.now() / 1000),
    c: cfg.network.chainId,
  };
  assertValidReceipt(receipt);
  const fp = await fingerprint(receipt);

  onProgress({ step: 'approve' });
  const result = await wallet.seal({ address: account.address }, { fingerprint: fp, total: receiptTotal(receipt) });

  onProgress({ step: 'broadcast', result });
  const saved: SavedReceipt = {
    receipt,
    txHash: result.txHash,
    fingerprint: fp,
    url: buildVerifyUrl(appBaseUrl(cfg), receipt, result.txHash),
    demo: wallet.kind === 'demo',
    height: result.height,
    createdAt: Date.now(),
  };
  // Save straight away: the seal is already broadcast, even if confirmation is slow.
  setState((st) => ({ receipts: [saved, ...st.receipts], seq: st.seq + 1 }));
  clearDraft();

  onProgress({ step: 'confirm', result });
  const tx = await waitForTx(result.txHash);
  if (tx?.height) {
    setState((st) => ({ receipts: st.receipts.map((r) => (r.txHash === saved.txHash ? { ...r, height: tx.height } : r)) }));
  }
  onProgress({ step: 'done', result, tx });
  return { ...saved, height: tx?.height ?? saved.height };
}
