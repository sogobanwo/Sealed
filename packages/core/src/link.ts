import { assertValidReceipt, canonicalJson, receiptTotal, type Receipt } from './receipt.ts';

/**
 * What goes on chain: a memo carrying the receipt fingerprint and its total.
 * The total is on chain so a buyer holding an edited copy can be shown the
 * amount the seller really signed. Items and names never go on chain.
 *
 *   SEALED1 <64 hex fingerprint> <total in kobo>
 */
export const MEMO_PREFIX = 'SEALED1';

export function buildMemo(fp: string, totalKobo: number): string {
  if (!/^[0-9a-f]{64}$/.test(fp)) throw new Error('fingerprint must be 64 hex chars');
  return `${MEMO_PREFIX} ${fp} ${totalKobo}`;
}

export function memoFor(r: Receipt, fp: string): string {
  return buildMemo(fp, receiptTotal(r));
}

export interface SealMemo {
  fp: string;
  total: number;
}

export function parseMemo(memo: string | undefined | null): SealMemo | null {
  const m = (memo ?? '').trim().match(/^SEALED1 ([0-9a-f]{64}) (\d{1,15})$/);
  return m ? { fp: m[1], total: Number(m[2]) } : null;
}

function b64urlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('not base64url');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function encodeReceipt(r: Receipt): string {
  return b64urlEncode(new TextEncoder().encode(canonicalJson(r)));
}

export function decodeReceipt(payload: string): Receipt {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(b64urlDecode(payload)));
  } catch {
    throw new Error('This link is damaged: the receipt inside it could not be read.');
  }
  assertValidReceipt(parsed);
  return parsed;
}

/**
 * The QR link. Everything after # stays on the buyer's phone: browsers never
 * send the fragment to a server, so the receipt contents stay private.
 *   https://sealed.app/#/v/<receipt>.<txHash>
 */
export function buildVerifyUrl(origin: string, r: Receipt, txHash: string): string {
  const base = origin.replace(/[#?].*$/, '').replace(/\/$/, '');
  return `${base}/#/v/${encodeReceipt(r)}.${txHash}`;
}

export interface VerifyLink {
  receipt: Receipt;
  txHash: string;
}

/** Accepts a full URL, a "#/v/…" fragment or just "<payload>.<hash>". */
export function parseVerifyLink(input: string): VerifyLink {
  const raw = input.trim();
  const frag = raw.includes('#') ? raw.slice(raw.indexOf('#') + 1) : raw;
  const body = frag.replace(/^\/?v\//, '');
  const dot = body.lastIndexOf('.');
  if (dot <= 0) throw new Error('That is not a Sealed receipt link.');
  const txHash = body.slice(dot + 1);
  if (!/^[0-9A-Za-z-]{8,128}$/.test(txHash)) throw new Error('This link has no valid transaction id.');
  return { receipt: decodeReceipt(body.slice(0, dot)), txHash };
}
