import { assertValidReceipt, canonicalJson, type Receipt } from './receipt.ts';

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
