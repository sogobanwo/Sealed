import type { ChainTx } from '@sealed/core';

/**
 * Reads a transaction back from a Cosmos REST (LCD) endpoint:
 *   GET {rest}/cosmos/tx/v1beta1/txs/{hash}
 * and turns it into the ChainTx the verifier needs. Works without any wallet.
 */

interface RawAttr { key: string; value: string }
interface RawEvent { type: string; attributes?: RawAttr[] }
interface RawTxResponse {
  tx_response?: {
    txhash?: string;
    code?: number;
    height?: string | number;
    timestamp?: string;
    events?: RawEvent[];
    logs?: { events?: RawEvent[] }[];
    tx?: RawTx;
  };
  tx?: RawTx;
}
interface RawTx {
  body?: { memo?: string; messages?: { '@type'?: string; from_address?: string }[] };
}

/** Older nodes base64-encode event keys and values. Decode only when the result is clean ASCII. */
function maybeB64(s: string): string {
  if (!s || !/^[A-Za-z0-9+/]+={0,2}$/.test(s) || s.length % 4 !== 0) return s;
  try {
    const d = atob(s);
    return /^[\x20-\x7e]+$/.test(d) ? d : s;
  } catch {
    return s;
  }
}

function allEvents(r: NonNullable<RawTxResponse['tx_response']>): RawEvent[] {
  return [...(r.events ?? []), ...(r.logs ?? []).flatMap((l) => l.events ?? [])];
}

export function pqcStatusFromEvents(events: RawEvent[]): ChainTx['pqc'] {
  let seen: ChainTx['pqc'] = 'unknown';
  for (const ev of events) {
    if (!/pqc_hybrid_verify/i.test(ev.type)) continue;
    for (const a of ev.attributes ?? []) {
      const key = maybeB64(a.key);
      const value = maybeB64(a.value ?? '').toLowerCase();
      if (/status|result|verified/i.test(key)) {
        if (value === 'verified' || value === 'true' || value === 'ok') seen = 'verified';
        else if (value) return 'failed';
      }
    }
  }
  return seen;
}

export function normaliseTx(json: RawTxResponse, source: string): ChainTx | null {
  const r = json.tx_response;
  if (!r?.txhash) return null;
  const tx = r.tx ?? json.tx;
  const msg = tx?.body?.messages?.[0];
  return {
    hash: r.txhash.toUpperCase(),
    code: Number(r.code ?? 0),
    height: r.height === undefined ? undefined : Number(r.height),
    time: r.timestamp,
    memo: tx?.body?.memo ?? '',
    signer: msg?.from_address ?? '',
    pqc: pqcStatusFromEvents(allEvents(r)),
    source,
  };
}

export class TxLookupError extends Error {}

export async function fetchTx(rest: string, hash: string, fetchImpl: typeof fetch = fetch): Promise<ChainTx | null> {
  const base = rest.replace(/\/$/, '');
  const url = `${base}/cosmos/tx/v1beta1/txs/${encodeURIComponent(hash.toUpperCase())}`;
  let res: Response;
  try {
    res = await fetchImpl(url, { headers: { accept: 'application/json' } });
  } catch {
    throw new TxLookupError('Could not reach QoreChain. Check your connection and try again.');
  }
  if (res.status === 404 || res.status === 400) return null;
  const body = (await res.json().catch(() => null)) as (RawTxResponse & { code?: number; message?: string }) | null;
  if (!res.ok) {
    if (body && /not found/i.test(body.message ?? '')) return null;
    throw new TxLookupError(`QoreChain returned an error (${res.status}).`);
  }
  if (!body) throw new TxLookupError('QoreChain sent an unreadable answer.');
  return normaliseTx(body, base);
}
