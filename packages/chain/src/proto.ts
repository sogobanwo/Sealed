/**
 * Minimal protobuf writer for the one message Sealed sends:
 *
 *   message Coin    { string denom = 1; string amount = 2; }
 *   message MsgSend { string from_address = 1; string to_address = 2; repeated Coin amount = 3; }
 *
 * QoreX's signAndBroadcast takes messages as { typeUrl, value } with value as
 * protobuf bytes, so we encode by hand instead of pulling in cosmjs.
 */

function varint(n: number): number[] {
  const out: number[] = [];
  let v = n >>> 0;
  while (v > 0x7f) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return out;
}

function lengthDelimited(field: number, bytes: Uint8Array | number[]): number[] {
  const b = Array.from(bytes);
  return [...varint((field << 3) | 2), ...varint(b.length), ...b];
}

function str(field: number, s: string): number[] {
  return s ? lengthDelimited(field, new TextEncoder().encode(s)) : [];
}

export interface Coin {
  denom: string;
  amount: string;
}

export function encodeCoin(c: Coin): Uint8Array {
  return Uint8Array.from([...str(1, c.denom), ...str(2, c.amount)]);
}

export function encodeMsgSend(from: string, to: string, amount: Coin[]): Uint8Array {
  return Uint8Array.from([
    ...str(1, from),
    ...str(2, to),
    ...amount.flatMap((c) => lengthDelimited(3, encodeCoin(c))),
  ]);
}

export const MSG_SEND_TYPE_URL = '/cosmos.bank.v1beta1.MsgSend';

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
