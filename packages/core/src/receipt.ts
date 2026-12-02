/**
 * The receipt model. Keys are short on purpose: the whole receipt travels inside
 * the QR link, and a shorter link means a smaller QR that cheap cameras read faster.
 * Money is always an integer number of kobo (1 naira = 100 kobo).
 */

export type PaidBy = 'transfer' | 'cash' | 'pos';

export interface Item {
  /** item name */
  n: string;
  /** quantity (positive integer) */
  q: number;
  /** unit price in kobo */
  p: number;
}

export interface Receipt {
  /** schema version */
  v: 1;
  /** human receipt number, e.g. SLD-2026-0043 */
  id: string;
  /** shop name */
  s: string;
  /** seller's 0x wallet address that sends the seal to the SealedRegistry contract */
  a: string;
  /** buyer name (optional) */
  b?: string;
  items: Item[];
  /** how the buyer paid */
  m: PaidBy;
  /** issued at, unix seconds */
  t: number;
  /** network id, e.g. qorechain-diana */
  c: string;
}

export const PAID_BY_LABEL: Record<PaidBy, string> = {
  transfer: 'Transfer',
  cash: 'Cash',
  pos: 'POS',
};

export function lineTotal(item: Item): number {
  return item.q * item.p;
}

export function receiptTotal(r: Pick<Receipt, 'items'>): number {
  return r.items.reduce((sum, it) => sum + lineTotal(it), 0);
}

/** Throws a readable error when a receipt is malformed. Used before sealing and when decoding links. */
export function assertValidReceipt(r: unknown): asserts r is Receipt {
  const fail = (why: string): never => {
    throw new Error(`Invalid receipt: ${why}`);
  };
  if (!r || typeof r !== 'object') fail('not an object');
  const x = r as Record<string, unknown>;
  if (x.v !== 1) fail('unsupported version');
  if (typeof x.id !== 'string' || !x.id) fail('missing receipt number');
  if (typeof x.s !== 'string' || !x.s.trim()) fail('missing shop name');
  if (typeof x.a !== 'string' || !/^0x[0-9a-f]{40}$/.test(x.a)) fail('missing seller address');
  if (x.b !== undefined && typeof x.b !== 'string') fail('bad buyer');
  if (!Array.isArray(x.items) || x.items.length === 0) fail('no items');
  if ((x.items as unknown[]).length > 50) fail('too many items');
  for (const it of x.items as unknown[]) {
    const i = it as Record<string, unknown>;
    if (typeof i?.n !== 'string' || !i.n.trim()) fail('item without a name');
    if (!Number.isInteger(i.q) || (i.q as number) < 1) fail(`bad quantity for ${String(i.n)}`);
    if (!Number.isInteger(i.p) || (i.p as number) < 0) fail(`bad price for ${String(i.n)}`);
  }
  if (!['transfer', 'cash', 'pos'].includes(x.m as string)) fail('bad payment method');
  if (!Number.isInteger(x.t) || (x.t as number) <= 0) fail('bad time');
  if (typeof x.c !== 'string' || !x.c) fail('missing network');
}

/**
 * Canonical JSON: object keys sorted, no whitespace, undefined dropped.
 * The fingerprint is taken over this exact string, so the same receipt
 * always hashes the same way on every device.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('non-finite number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 of the canonical receipt, as 64 lowercase hex characters. */
export async function fingerprint(r: Receipt): Promise<string> {
  const data = new TextEncoder().encode(canonicalJson(r));
  return toHex(await globalThis.crypto.subtle.digest('SHA-256', data));
}

/** e.g. SLD-2026-0043 */
export function formatReceiptNumber(seq: number, year = new Date().getFullYear()): string {
  return `SLD-${year}-${String(seq).padStart(4, '0')}`;
}

export function shortHash(h: string, head = 6, tail = 4): string {
  if (h.length <= head + tail + 1) return h;
  return `${h.slice(0, head)}…${h.slice(-tail)}`;
}
