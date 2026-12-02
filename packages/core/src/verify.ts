import { parseMemo } from './link.ts';
import { fingerprint, receiptTotal, type Receipt } from './receipt.ts';

/** A transaction as the verify page needs it, whatever node or adapter supplied it. */
export interface ChainTx {
  hash: string;
  /** 0 means the chain accepted it */
  code: number;
  height?: number;
  memo: string;
  /** bech32 address that signed (the MsgSend sender) */
  signer: string;
  /** did the chain confirm both the classical and the ML-DSA-87 signature? */
  pqc: 'verified' | 'failed' | 'unknown';
  /** ISO time from the block, when known */
  time?: string;
  /** where this record came from, e.g. the REST host or "demo" */
  source: string;
}

export type CheckState = 'pass' | 'fail' | 'unknown';

export type VerifyStatus =
  | 'verified' // everything matches
  | 'tampered' // the seal exists but this copy was changed
  | 'wrong_signer' // sealed by a different wallet than the receipt claims
  | 'not_hybrid' // on chain but the post-quantum signature is missing or failed
  | 'not_found' // no such transaction
  | 'failed_tx'; // the chain rejected the transaction

export interface VerifyResult {
  status: VerifyStatus;
  fingerprint: string;
  shownTotal: number;
  /** the total the seller sealed, read from the chain memo */
  signedTotal?: number;
  checks: {
    onChain: CheckState;
    signer: CheckState;
    pqc: CheckState;
    contents: CheckState;
  };
}

export async function verifyReceipt(receipt: Receipt, tx: ChainTx | null): Promise<VerifyResult> {
  const fp = await fingerprint(receipt);
  const shownTotal = receiptTotal(receipt);
  const base = { fingerprint: fp, shownTotal };

  if (!tx) {
    return { ...base, status: 'not_found', checks: { onChain: 'fail', signer: 'unknown', pqc: 'unknown', contents: 'unknown' } };
  }
  if (tx.code !== 0) {
    return { ...base, status: 'failed_tx', checks: { onChain: 'fail', signer: 'unknown', pqc: 'unknown', contents: 'unknown' } };
  }

  const memo = parseMemo(tx.memo);
  const contents: CheckState = memo && memo.fp === fp ? 'pass' : 'fail';
  const signer: CheckState = tx.signer === receipt.a ? 'pass' : 'fail';
  const pqc: CheckState = tx.pqc === 'verified' ? 'pass' : tx.pqc === 'failed' ? 'fail' : 'unknown';
  const checks = { onChain: 'pass' as CheckState, signer, pqc, contents };
  const signedTotal = memo?.total;

  // Order matters: an edited copy is the headline even if other checks also fail.
  let status: VerifyStatus;
  if (contents === 'fail') status = 'tampered';
  else if (signer === 'fail') status = 'wrong_signer';
  else if (pqc !== 'pass') status = 'not_hybrid';
  else status = 'verified';

  return { ...base, status, signedTotal, checks };
}
