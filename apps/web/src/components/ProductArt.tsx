import type { ProductKind } from '../lib/store.ts';

/**
 * Product picture. A seller's own photo when they added one in Settings;
 * otherwise a colourful packshot-style illustration drawn for the product.
 */
interface Palette {
  body: string;
  shade: string;
  label: string;
  ink: string;
  cap?: string;
  text: string;
}

const PALETTES: Record<string, Palette> = {
  rice: { body: '#EFE3C8', shade: '#D6C49C', label: '#1F7A3E', ink: '#FFFFFF', text: 'RICE' },
  gnut: { body: '#F5C842', shade: '#DDA800', label: '#0F5132', ink: '#FFFFFF', cap: '#C92A2A', text: 'OIL' },
  noodles: { body: '#F28C28', shade: '#C86A12', label: '#FFD43B', ink: '#7A2E00', text: 'NOODLES' },
  garri: { body: '#F8F7F0', shade: '#DCDACB', label: '#2E8B57', ink: '#FFFFFF', text: 'GARRI' },
  milk: { body: '#1E5AA8', shade: '#163F78', label: '#FFFFFF', ink: '#1E5AA8', text: 'MILK' },
  palm: { body: '#D9480F', shade: '#A6360A', label: '#FFF3BF', ink: '#8A2A06', cap: '#2B8A3E', text: 'PALM' },
  tomato: { body: '#E03131', shade: '#AF2121', label: '#2B8A3E', ink: '#FFFFFF', text: 'TOMATO' },
  spag: { body: '#FCC419', shade: '#DFA600', label: '#1864AB', ink: '#FFFFFF', text: 'PASTA' },
  water: { body: '#A5D8FF', shade: '#74B9F0', label: '#1971C2', ink: '#FFFFFF', cap: '#1971C2', text: 'WATER' },
  malt: { body: '#5C3A1E', shade: '#3B2412', label: '#F59F00', ink: '#3B2412', text: 'MALT' },
};

const FALLBACK: Omit<Palette, 'text'>[] = [
  { body: '#69DB7C', shade: '#37B24D', label: '#FFFFFF', ink: '#2B8A3E' },
  { body: '#FF8787', shade: '#E03131', label: '#FFFFFF', ink: '#C92A2A' },
  { body: '#74C0FC', shade: '#339AF0', label: '#FFFFFF', ink: '#1864AB' },
  { body: '#FFD43B', shade: '#FAB005', label: '#5C3A1E', ink: '#FFFFFF' },
  { body: '#B197FC', shade: '#845EF7', label: '#FFFFFF', ink: '#5F3DC4' },
  { body: '#FFA94D', shade: '#FD7E14', label: '#FFFFFF', ink: '#D9480F' },
];

function paletteFor(id: string, name: string): Palette {
  if (PALETTES[id]) return PALETTES[id];
  let h = 0;
  for (const ch of id + name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const word = name.split(/[\s,]+/)[0] ?? '';
  return { ...FALLBACK[h % FALLBACK.length], text: word.toUpperCase().slice(0, 8) };
}

function Label({ x, y, w, h, p, size = 11 }: { x: number; y: number; w: number; h: number; p: Palette; size?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={4} fill={p.label} />
      <text x={x + w / 2} y={y + h / 2 + size * 0.36} textAnchor="middle" fontFamily="'Plus Jakarta Sans', system-ui, sans-serif" fontWeight={800} fontSize={size} letterSpacing="0.04em" fill={p.ink}>
        {p.text}
      </text>
    </g>
  );
}

function Art({ kind, p }: { kind: ProductKind; p: Palette }) {
  const shadow = <ellipse cx="60" cy="108" rx="34" ry="5" fill="#000" opacity="0.10" />;
  switch (kind) {
    case 'bag':
      return (
        <>
          {shadow}
          <path d="M34 26h52l-6 10c10 8 14 22 14 36 0 22-12 34-34 34S26 94 26 72c0-14 4-28 14-36z" fill={p.body} />
          <path d="M80 36c10 8 14 22 14 36 0 22-12 34-34 34 14-4 22-16 22-34 0-14-2-26-2-36z" fill={p.shade} opacity="0.7" />
          <path d="M38 34h44" stroke={p.shade} strokeWidth="4" strokeLinecap="round" />
          <path d="M42 22c6 4 30 4 36 0" stroke={p.shade} strokeWidth="3" fill="none" strokeLinecap="round" />
          <Label x={36} y={58} w={48} h={20} p={p} size={p.text.length > 5 ? 9 : 11} />
          <path d="M44 86h32M48 92h24" stroke={p.shade} strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'bottle':
      return (
        <>
          {shadow}
          <rect x="52" y="12" width="16" height="10" rx="3" fill={p.cap ?? p.shade} />
          <path d="M53 22h14v10l9 12v56a6 6 0 01-6 6H50a6 6 0 01-6-6V44l9-12z" fill={p.body} />
          <path d="M67 32l9 12v56a6 6 0 01-6 6h-6V44z" fill={p.shade} opacity="0.55" />
          <path d="M50 46v48" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="4" strokeLinecap="round" />
          <Label x={44} y={60} w={32} h={24} p={p} size={p.text.length > 4 ? 7.5 : 10} />
        </>
      );
    case 'box':
      return (
        <>
          {shadow}
          <path d="M30 30l6-8h48l6 8z" fill={p.shade} />
          <rect x="30" y="30" width="60" height="76" rx="5" fill={p.body} />
          <rect x="74" y="30" width="16" height="76" rx="5" fill={p.shade} opacity="0.45" />
          <rect x="30" y="30" width="60" height="10" fill={p.shade} opacity="0.55" />
          <Label x={34} y={56} w={52} h={22} p={p} size={p.text.length > 6 ? 8.5 : 11} />
          <circle cx="60" cy="92" r="6" fill="#FFFFFF" opacity="0.45" />
        </>
      );
    case 'can':
    default:
      return (
        <>
          {shadow}
          <path d="M34 30v66c0 6 12 10 26 10s26-4 26-10V30z" fill={p.body} />
          <path d="M72 30v74c8-1 14-4 14-8V30z" fill={p.shade} opacity="0.6" />
          <ellipse cx="60" cy="30" rx="26" ry="9" fill="#CED4DA" />
          <ellipse cx="60" cy="30" rx="20" ry="6" fill="#ADB5BD" />
          <path d="M34 50h52v28H34z" fill={p.label} />
          <text x="60" y="68.5" textAnchor="middle" fontFamily="'Plus Jakarta Sans', system-ui, sans-serif" fontWeight={800} fontSize={p.text.length > 5 ? 9 : 11} letterSpacing="0.04em" fill={p.ink}>{p.text}</text>
          <path d="M40 38v54" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="4" strokeLinecap="round" />
        </>
      );
  }
}

export function ProductArt({ id, name, kind, photo, size = 120 }: { id: string; name: string; kind: ProductKind; photo?: string; size?: number }) {
  if (photo) {
    return <img src={photo} alt="" width={size} height={size} style={{ width: size, height: size, objectFit: 'contain' }} loading="lazy" />;
  }
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <Art kind={kind} p={paletteFor(id, name)} />
    </svg>
  );
}

/** Shrinks a photo the seller picks to a small JPEG data URL so it fits in browser storage. */
export async function photoToDataUrl(file: File, max = 480): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext('2d');
  if (!g) throw new Error('Canvas unavailable');
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
