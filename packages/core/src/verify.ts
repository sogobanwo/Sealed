import { fingerprint, receiptTotal, type Receipt } from './receipt.ts';

/** A seal transaction as the verify page needs it, whatever node or adapter supplied it. */
export interface ChainTx {
  hash: string;
  /** 0 means the chain accepted it */
  code: number;
  height?: number;
  /** what the SealedRegistry recorded: receipt fingerprint and total in kobo */
  seal: { fp: string; total: number } | null;
  /** 0x address the registry recorded as the seller */
  signer: string;
  /** did the seller's account have an ML-DSA-87 key registered on QoreChain? */
  pqc: 'verified' | 'failed' | 'unknown';
  /** ISO time from the block, when known */
  time?: string;
  /** where this record came from, e.g. the RPC host or "demo" */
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
  /** the total the seller sealed, read from the Sealed contract */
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

  const contents: CheckState = tx.seal?.fp === fp ? 'pass' : 'fail';
  const signer: CheckState = tx.signer.toLowerCase() === receipt.a.toLowerCase() ? 'pass' : 'fail';
  const pqc: CheckState = tx.pqc === 'verified' ? 'pass' : tx.pqc === 'failed' ? 'fail' : 'unknown';
  const checks = { onChain: 'pass' as CheckState, signer, pqc, contents };
  const signedTotal = tx.seal?.total;

  // Order matters: an edited copy is the headline even if other checks also fail.
  let status: VerifyStatus;
  if (contents === 'fail') status = 'tampered';
  else if (signer === 'fail') status = 'wrong_signer';
  else if (pqc !== 'pass') status = 'not_hybrid';
  else status = 'verified';

  return { ...base, status, signedTotal, checks };
}
