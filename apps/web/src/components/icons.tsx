import type { CSSProperties } from 'react';

const P = {
  cart: 'M3 4h2l2.4 11.2a2 2 0 002 1.6h7.7a2 2 0 002-1.5L21 8H6.2M10 21h.01M17 21h.01',
  receipts: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5.5 12.5l4 4 9-9.5',
  x: 'M7 7l10 10M17 7L7 17',
  lock: 'M5 11h14v9H5zM8 11V8a4 4 0 018 0v3',
  arrow: 'M4 12h16M14 6l6 6-6 6',
  back: 'M15 5l-7 7 7 7',
  warn: 'M12 3l9 16H3zM12 10v4M12 17v.01',
  info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7.5v.01',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  copy: 'M8 8h12v12H8zM16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2',
  print: 'M7 9V4h10v5M7 17H5a1 1 0 01-1-1v-6a1 1 0 011-1h14a1 1 0 011 1v6a1 1 0 01-1 1h-2M7 14h10v6H7z',
  whatsapp: 'M4 20l1.3-3.9A8 8 0 1112 20a8 8 0 01-4.1-1.1zM9 9.5c.3 2 2.3 4.2 4.5 4.8l1.2-1.2 1.8.8',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  moon: 'M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  menu: 'M4 7h16M4 12h16M4 17h10',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  wallet: 'M3 7h18v12H3zM16 12h2M3 7l3-3h11',
  refresh: 'M20 11a8 8 0 10-2.3 5.7M20 5v6h-6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
} as const;

export type IconName = keyof typeof P;

export function Icon({ name, size = 20, color = 'currentColor', width = 1.9, style, className }: { name: IconName; size?: number; color?: string; width?: number; style?: CSSProperties; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" style={style} className={className}>
      <path d={P[name]} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Diamond({ size = 10, color = '#6D5BF0' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true">
      <path d="M5 0l5 5-5 5-5-5z" fill={color} />
    </svg>
  );
}

export function Spinner({ size = 22, color = '#6D5BF0', track = 'var(--pq-line)' }: { size?: number; color?: string; track?: string }) {
  return (
    <svg className="spin" width={size} height={size} viewBox="0 0 22 22" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="8.5" stroke={track} strokeWidth="2.5" />
      <path d="M11 2.5a8.5 8.5 0 018.5 8.5" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Decorative concentric rings used on dark-green panels. */
export function Rings({ size, style, color = '#DDF36A', radii = [0.25, 0.38, 0.49] }: { size: number; style?: CSSProperties; color?: string; radii?: number[] }) {
  return (
    <svg className="rings a-ripple" width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none" aria-hidden="true" style={style}>
      {radii.map((r, i) => (
        <circle key={r} cx={size / 2} cy={size / 2} r={size * r} stroke={color} strokeOpacity={[0.3, 0.16, 0.08][i] ?? 0.06} />
      ))}
    </svg>
  );
}

const KIND_PATHS = {
  bag: ['M22 12h20l-4 7c7 4 10 12 10 20 0 9-6 13-16 13s-16-4-16-13c0-8 3-16 10-20z', 'M24 19h16M27 34h10'],
  bottle: ['M28 8h8v7l5 7v30a4 4 0 01-4 4H27a4 4 0 01-4-4V22l5-7z', 'M23 30h18M23 42h18'],
  box: ['M12 22l20-10 20 10v22L32 54 12 44z', 'M12 22l20 10 20-10M32 32v22'],
  can: ['M18 16c0-3 6-5 14-5s14 2 14 5v32c0 3-6 5-14 5s-14-2-14-5z', 'M18 16c0 3 6 5 14 5s14-2 14-5M18 28h28'],
} as const;

export const TILE_BG: Record<string, string> = {
  rice: 'var(--t1)', gnut: 'var(--t2)', noodles: 'var(--t3)', garri: 'var(--t4)', milk: 'var(--t5)',
  palm: 'var(--t6)', tomato: 'var(--t7)', spag: 'var(--t8)', water: 'var(--t5)', malt: 'var(--t3)',
};
const FALLBACK_TILES = ['var(--t1)', 'var(--t2)', 'var(--t3)', 'var(--t4)', 'var(--t5)', 'var(--t6)', 'var(--t7)', 'var(--t8)'];
export function tileBg(id: string | undefined, name = ''): string {
  if (id && TILE_BG[id]) return TILE_BG[id];
  let h = 0;
  for (const ch of id ?? name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK_TILES[h % FALLBACK_TILES.length];
}

export function ProductIcon({ kind, size = 64 }: { kind: keyof typeof KIND_PATHS; size?: number }) {
  const [body, detail] = KIND_PATHS[kind];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d={body} style={{ fill: 'var(--icon-fill)', stroke: 'var(--ink)' }} strokeWidth="2" strokeLinejoin="round" />
      <path d={detail} style={{ stroke: 'var(--ink)' }} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
