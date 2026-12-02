import { parseNaira } from './money.ts';
import type { Item } from './receipt.ts';

/**
 * "Type it like you'd say it": turns a sale written in plain words into line items.
 *
 *   "2 bags rice 45k each, 1 groundnut oil 8500"
 *   "rice x2 @ 45,000; garri 7200"
 *   "3 milk"                      (price taken from the shop's catalog)
 *   "2 palm oil for 18k"          ("for" = price of the whole line)
 *
 * The result is always a draft: the seller checks it before anything is sealed.
 */

export interface CatalogItem {
  id: string;
  name: string;
  /** unit price in kobo */
  price: number;
}

export interface DraftItem extends Item {
  /** catalog id when the line matched a known product */
  catalogId?: string;
  /** true when no price was written and none was found in the catalog */
  needsPrice: boolean;
  /** the words this line came from */
  source: string;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, a: 1, an: 1,
};
const PACK_WORDS = new Set([
  'bag', 'bags', 'carton', 'cartons', 'tin', 'tins', 'pack', 'packs', 'pcs', 'pc', 'piece', 'pieces',
  'bottle', 'bottles', 'crate', 'crates', 'sachet', 'sachets', 'unit', 'units', 'of', 'x',
]);
const FILLER = new Set(['each', 'per', 'at', '@', 'for', 'total', 'naira', 'n', '₦', 'and', 'plus', 'the']);
const PRICE_RE = /^(?:₦|n)?\d[\d,]*(?:\.\d+)?(?:k|m)?$/i;

function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function singular(w: string): string {
  return w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
}

/** Best catalog match by shared words; requires at least one meaningful word in common. */
export function matchCatalog(name: string, catalog: CatalogItem[]): CatalogItem | undefined {
  const words = new Set(normalise(name).split(' ').map(singular).filter((w) => w.length > 1));
  let best: { item: CatalogItem; score: number } | undefined;
  for (const item of catalog) {
    const cw = normalise(item.name).split(' ').map(singular).filter((w) => w.length > 1);
    const shared = cw.filter((w) => words.has(w) && !/^\d/.test(w)).length;
    if (!shared) continue;
    const score = shared / cw.length + shared;
    if (!best || score > best.score) best = { item, score };
  }
  return best?.item;
}

function titleCase(s: string): string {
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function parseSaleText(text: string, catalog: CatalogItem[] = []): DraftItem[] {
  const chunks = text
    .split(/,(?!\d{3}(?!\d))|[;\n]+|\band\b|\bplus\b/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const out: DraftItem[] = [];
  for (const chunk of chunks) {
    const tokens = chunk.replace(/(\d)\s*(k|m)\b/gi, '$1$2').split(/\s+/).filter(Boolean);
    let qty: number | undefined;
    let price: number | undefined;
    let priceIsTotal = false;
    const nameParts: string[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const raw = tokens[i];
      const t = raw.toLowerCase();
      const next = tokens[i + 1]?.toLowerCase();

      // "x2" / "×2"
      const xq = t.match(/^[x×](\d+)$/);
      if (xq) { qty = Number(xq[1]); continue; }
      // leading quantity: "2", "two"
      if (qty === undefined && nameParts.length === 0 && price === undefined) {
        if (/^\d+$/.test(t) && Number(t) < 1000 && !(next && PRICE_RE.test(next) && !/[a-z]/.test(next) && tokens.length === 2)) {
          qty = Number(t); continue;
        }
        if (NUMBER_WORDS[t] !== undefined && next && !PRICE_RE.test(next)) { qty = NUMBER_WORDS[t]; continue; }
      }
      if (t === 'for' || t === 'total') { priceIsTotal = true; continue; }
      // sizes like 5l, 50kg, 500g stay part of the name
      if (/^\d+(?:\.\d+)?(kg|g|l|ltr|litres?|ml|cl)$/i.test(t)) { nameParts.push(raw); continue; }
      if (PRICE_RE.test(t) && (/[k₦n,]/.test(t) || Number(t.replace(/,/g, '')) >= 50 || nameParts.length > 0)) {
        const kobo = parseNaira(t.replace(/^n/i, ''));
        if (kobo !== null) { price = kobo; continue; }
      }
      if (FILLER.has(t) || PACK_WORDS.has(t)) continue;
      nameParts.push(raw);
    }

    const q = Math.max(1, qty ?? 1);
    const nameRaw = nameParts.join(' ').trim();
    if (!nameRaw) continue;
    const match = matchCatalog(nameRaw, catalog);
    let unit = price;
    if (unit !== undefined && priceIsTotal && q > 1) unit = Math.round(unit / q);
    if (unit === undefined && match) unit = match.price;

    out.push({
      n: match ? match.name : titleCase(nameRaw),
      q,
      p: unit ?? 0,
      catalogId: match?.id,
      needsPrice: unit === undefined,
      source: chunk,
    });
  }
  return out;
}
