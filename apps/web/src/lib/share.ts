import { formatNaira, receiptTotal, PAID_BY_LABEL, type Receipt } from '@sealed/core';
import { encodeQr } from '@sealed/qr';

export function whatsappUrl(r: Receipt, url: string): string {
  const text = `Your receipt from ${r.s}: ${formatNaira(receiptTotal(r))}. Check it's real (no app needed): ${url}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Draws a printable receipt image (white paper, black QR) and downloads it as PNG. */
export async function downloadReceiptPng(r: Receipt, url: string, txHash: string): Promise<void> {
  const W = 720;
  const qr = encodeQr(url, 'M');
  const qrPx = 400;
  const lineH = 44;
  const H = 360 + r.items.length * lineH + qrPx + 200;
  const c = document.createElement('canvas');
  const scale = 2;
  c.width = W * scale;
  c.height = H * scale;
  const g = c.getContext('2d');
  if (!g) return;
  g.scale(scale, scale);
  const font = (w: number, s: number, mono = false) => `${w} ${s}px ${mono ? "'Geist Mono', ui-monospace, monospace" : "'Plus Jakarta Sans', system-ui, sans-serif"}`;
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#0F2A1D';
  g.fillRect(0, 0, W, 120);
  g.fillStyle = '#FFFFFF';
  g.font = font(800, 34);
  g.fillText('sealed', 48, 74);
  g.fillStyle = '#DDF36A';
  g.fillText('.', 48 + g.measureText('sealed').width, 74);
  g.fillStyle = '#B7C9BE';
  g.font = font(600, 16);
  g.textAlign = 'right';
  g.fillText('Post-quantum sealed receipt', W - 48, 72);
  g.textAlign = 'left';

  let y = 176;
  g.fillStyle = '#121614';
  g.font = font(800, 28);
  g.fillText(r.s, 48, y);
  y += 34;
  g.fillStyle = '#4B524D';
  g.font = font(500, 16, true);
  g.fillText(`${r.id} · ${new Date(r.t * 1000).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}`, 48, y);
  y += 26;
  g.font = font(500, 16);
  g.fillText(`Buyer: ${r.b || '—'} · Paid by ${PAID_BY_LABEL[r.m]}`, 48, y);
  y += 30;
  g.strokeStyle = '#D5D9D0';
  g.setLineDash([6, 6]);
  g.beginPath();
  g.moveTo(48, y);
  g.lineTo(W - 48, y);
  g.stroke();
  g.setLineDash([]);
  y += 40;
  for (const it of r.items) {
    g.fillStyle = '#121614';
    g.font = font(600, 19);
    g.fillText(`${it.n}  × ${it.q}`, 48, y);
    g.textAlign = 'right';
    g.font = font(700, 19);
    g.fillText(formatNaira(it.q * it.p), W - 48, y);
    g.textAlign = 'left';
    y += lineH;
  }
  y += 8;
  g.font = font(700, 20);
  g.fillText('Total', 48, y + 10);
  g.textAlign = 'right';
  g.font = font(800, 40);
  g.fillText(formatNaira(receiptTotal(r)), W - 48, y + 14);
  g.textAlign = 'left';
  y += 50;

  const qx = (W - qrPx) / 2;
  const border = 4;
  const cell = qrPx / (qr.size + border * 2);
  g.fillStyle = '#FFFFFF';
  g.fillRect(qx, y, qrPx, qrPx);
  g.fillStyle = '#000000';
  for (let yy = 0; yy < qr.size; yy++)
    for (let xx = 0; xx < qr.size; xx++)
      if (qr.modules[yy][xx]) g.fillRect(qx + (xx + border) * cell, y + (yy + border) * cell, Math.ceil(cell), Math.ceil(cell));
  y += qrPx + 36;
  g.fillStyle = '#121614';
  g.font = font(800, 20);
  g.textAlign = 'center';
  g.fillText('Scan with any phone camera to check it is real', W / 2, y);
  g.fillStyle = '#6B726C';
  g.font = font(500, 14, true);
  g.fillText(`QoreChain tx ${txHash.slice(0, 16)}…`, W / 2, y + 30);
  g.fillText('This proves the seller issued this receipt. It is not a bank alert.', W / 2, y + 56);

  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${r.id}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
