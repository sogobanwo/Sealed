import { useMemo } from 'react';
import { encodeQr, qrSvgPath } from '@sealed/qr';

const SEAL_PATH = (() => {
  const p: string[] = [];
  for (let i = 0; i < 120; i++) {
    const t = (2 * Math.PI * i) / 120;
    const r = 40 + 3.2 * Math.cos(12 * t);
    p.push(`${(50 + r * Math.cos(t - Math.PI / 2)).toFixed(1)} ${(50 + r * Math.sin(t - Math.PI / 2)).toFixed(1)}`);
  }
  return `M${p.join(' L')}Z`;
})();

const PALETTES = {
  green: ['#17804A', '#DDF36A', '#FFFFFF'],
  lime: ['#DDF36A', '#0F2A1D', '#0F2A1D'],
  mono: ['#121614', '#FFFFFF', '#FFFFFF'],
} as const;

/** The Sealed mark: a 12-point seal with a signature ring and a check. */
export function Mark({ size = 32, variant = 'green', label }: { size?: number; variant?: keyof typeof PALETTES; label?: string }) {
  const [fill, ring, check] = PALETTES[variant];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ flex: 'none' }}>
      <path d={SEAL_PATH} fill={fill} />
      <circle cx="50" cy="50" r="29" stroke={ring} strokeWidth="2.5" />
      <path d="M36.5 51l9.5 9.5L64 41.5" stroke={check} strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ size = 26, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <span className="row" style={{ gap: size * 0.38 }}>
      <Mark size={size * 1.3} variant={onDark ? 'lime' : 'green'} />
      <span className="wordmark" style={{ fontSize: size, color: onDark ? '#FFFFFF' : undefined }}>
        sealed<i style={onDark ? { color: '#DDF36A' } : undefined}>.</i>
      </span>
    </span>
  );
}

/** QR code as crisp SVG: black modules on white, 4-module quiet zone. */
export function QrCode({ text, size = 220, label = 'QR code that opens the verify page for this receipt' }: { text: string; size?: number; label?: string }) {
  const { d, dim } = useMemo(() => {
    const qr = encodeQr(text, 'M');
    return { d: qrSvgPath(qr, 4), dim: qr.size + 8 };
  }, [text]);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${dim} ${dim}`} role="img" aria-label={label} shapeRendering="crispEdges" style={{ background: '#FFFFFF', borderRadius: 12 }} data-qr={text}>
      <path d={d} fill="#000000" />
    </svg>
  );
}
