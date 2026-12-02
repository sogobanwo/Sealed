// Emits one QR per (error level, version) up to version 30 as JSON, for scripts/verify-qr.py.
import { encodeQr } from '../packages/qr/src/index.ts';
const out: { t: string; ecl: string; v: number; m: string[] }[] = [];
const seen = new Set<string>();
for (const ecl of ['L', 'M', 'Q', 'H'] as const)
  for (let n = 10; n < 1300; n += 9) {
    const t = 'X' + Array.from({ length: n }, (_, i) => String.fromCharCode(97 + ((i * 7 + n) % 26))).join('');
    let q;
    try { q = encodeQr(t, ecl); } catch { continue; }
    const key = ecl + q.version;
    if (seen.has(key) || q.version > 30) continue;
    seen.add(key);
    out.push({ t, ecl, v: q.version, m: q.modules.map((r) => r.map((b) => (b ? 1 : 0)).join('')) });
  }
process.stdout.write(JSON.stringify(out));
