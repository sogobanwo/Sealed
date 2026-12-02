import { useSyncExternalStore } from 'react';
import type { CatalogItem, PaidBy, Receipt } from '@sealed/core';

/** Everything the seller's browser remembers. Receipts are also recoverable from their QR links. */
export type ProductKind = 'bag' | 'bottle' | 'box' | 'can';

export interface Product extends CatalogItem {
  unit: string;
  /** price is per this, e.g. "bag" → ₦45,000 / bag */
  per?: string;
  kind: ProductKind;
  category: string;
  /** seller's own photo (small JPEG data URL), added in Settings */
  photo?: string;
}

export function perLabel(p: Product): string {
  if (p.per) return p.per;
  const u = p.unit.toLowerCase();
  const m = u.match(/bag|carton|tin|pack|can|bottle|crate|sachet|litre|kg/);
  return m ? m[0] : 'each';
}

export interface SavedReceipt {
  receipt: Receipt;
  txHash: string;
  fingerprint: string;
  url: string;
  demo: boolean;
  height?: number;
  shield?: string;
  createdAt: number;
}

export interface DraftLine {
  n: string;
  q: number;
  p: number;
  productId?: string;
}

export interface State {
  shop: { name: string; place: string };
  walletMode: 'qorex' | 'demo';
  account?: { address: string; kind: 'qorex' | 'demo' };
  products: Product[];
  draft: { lines: DraftLine[]; buyer: string; paidBy: PaidBy };
  receipts: SavedReceipt[];
  seq: number;
  theme: 'light' | 'dark' | 'system';
}

export const DEFAULT_PRODUCTS: Product[] = [
  { id: 'rice', name: 'Rice, 50kg bag', unit: 'Long grain, 50kg', per: 'bag', price: 4_500_000, kind: 'bag', category: 'Grains' },
  { id: 'gnut', name: 'Groundnut oil, 5L', unit: 'Pure, 5 litres', per: 'bottle', price: 850_000, kind: 'bottle', category: 'Oils' },
  { id: 'noodles', name: 'Noodles', unit: 'Carton of 40', per: 'carton', price: 980_000, kind: 'box', category: 'Provisions' },
  { id: 'garri', name: 'Garri, white', unit: 'Ijebu, 10kg', per: 'bag', price: 720_000, kind: 'bag', category: 'Grains' },
  { id: 'milk', name: 'Evaporated milk', unit: 'Tin, 160g', per: 'tin', price: 135_000, kind: 'can', category: 'Provisions' },
  { id: 'palm', name: 'Palm oil, 4L', unit: 'Red, 4 litres', per: 'bottle', price: 900_000, kind: 'bottle', category: 'Oils' },
  { id: 'tomato', name: 'Tomato paste', unit: 'Tin, 210g', per: 'tin', price: 65_000, kind: 'can', category: 'Provisions' },
  { id: 'spag', name: 'Spaghetti', unit: 'Pack, 500g', per: 'pack', price: 110_000, kind: 'box', category: 'Grains' },
  { id: 'water', name: 'Bottled water', unit: '12 × 75cl', per: 'pack', price: 300_000, kind: 'bottle', category: 'Drinks' },
  { id: 'malt', name: 'Malt drink', unit: 'Can, 330ml', per: 'can', price: 70_000, kind: 'can', category: 'Drinks' },
];

const KEY = 'sealed.state.v1';

const initial: State = {
  shop: { name: '', place: '' },
  walletMode: 'qorex',
  products: DEFAULT_PRODUCTS,
  draft: { lines: [], buyer: '', paidBy: 'transfer' },
  receipts: [],
  seq: 1,
  theme: 'system',
};

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initial;
    const s = JSON.parse(raw) as Partial<State>;
    return { ...initial, ...s, draft: { ...initial.draft, ...(s.draft ?? {}) }, shop: { ...initial.shop, ...(s.shop ?? {}) } };
  } catch {
    return initial;
  }
}

let state: State = load();
const listeners = new Set<() => void>();

export function getState(): State {
  return state;
}

export function setState(update: Partial<State> | ((s: State) => Partial<State>)): void {
  const patch = typeof update === 'function' ? update(state) : update;
  state = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode: keep in memory */
  }
  listeners.forEach((l) => l());
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => select(state),
  );
}

// ---- draft helpers ----
export function addProduct(p: Product, delta = 1): void {
  setState((s) => {
    const lines = [...s.draft.lines];
    const i = lines.findIndex((l) => l.productId === p.id);
    if (i === -1 && delta > 0) lines.push({ n: p.name, q: delta, p: p.price, productId: p.id });
    else if (i !== -1) {
      const q = lines[i].q + delta;
      if (q <= 0) lines.splice(i, 1);
      else lines[i] = { ...lines[i], q };
    }
    return { draft: { ...s.draft, lines } };
  });
}

export function setLineQty(index: number, q: number): void {
  setState((s) => {
    const lines = [...s.draft.lines];
    if (q <= 0) lines.splice(index, 1);
    else lines[index] = { ...lines[index], q };
    return { draft: { ...s.draft, lines } };
  });
}

export function addLines(newLines: DraftLine[]): void {
  setState((s) => {
    const lines = [...s.draft.lines];
    for (const nl of newLines) {
      const i = nl.productId ? lines.findIndex((l) => l.productId === nl.productId) : -1;
      if (i !== -1) lines[i] = { ...lines[i], q: lines[i].q + nl.q };
      else lines.push(nl);
    }
    return { draft: { ...s.draft, lines } };
  });
}

export function clearDraft(): void {
  setState((s) => ({ draft: { ...s.draft, lines: [], buyer: '' } }));
}

/** Read-only lookup of a receipt this browser sealed. */
export function findSaved(id: string): SavedReceipt | undefined {
  return state.receipts.find((r) => r.receipt.id === id || r.txHash === id);
}
