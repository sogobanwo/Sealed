const fmtWhole = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0, minimumFractionDigits: 0 });
const fmtKobo = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 9850000 → "₦98,500"; 135 → "₦1.35" */
export function formatNaira(kobo: number): string {
  const s = kobo % 100 === 0 ? fmtWhole.format(kobo / 100) : fmtKobo.format(kobo / 100);
  // Some ICU builds print "NGN 98,500"; the design always uses the naira sign.
  return s.replace(/NGN\s?/, '₦');
}

/** Compact form for stat cards: ₦1.24M, ₦980k, ₦650 */
export function formatNairaCompact(kobo: number): string {
  const n = kobo / 100;
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 10_000) return `₦${Math.round(n / 1000)}k`;
  return formatNaira(kobo);
}

/**
 * Parse a naira amount the way people write it in a market:
 * "45k", "45,000", "₦45000", "8.5k", "1.2m", "650". Returns kobo, or null.
 */
export function parseNaira(input: string): number | null {
  const m = input.trim().toLowerCase().replace(/[₦,\s]|ngn|naira/g, '').match(/^(\d+(?:\.\d+)?)(k|m)?$/);
  if (!m) return null;
  const base = Number(m[1]);
  const mult = m[2] === 'k' ? 1_000 : m[2] === 'm' ? 1_000_000 : 1;
  const kobo = Math.round(base * mult * 100);
  return Number.isFinite(kobo) ? kobo : null;
}
