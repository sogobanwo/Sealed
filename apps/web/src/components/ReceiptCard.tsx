import type { ReactNode } from 'react';
import { formatNaira, PAID_BY_LABEL, receiptTotal, type Receipt } from '@sealed/core';

export function formatWhen(t: number): string {
  return new Date(t * 1000).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function ReceiptCard({ r, stamp, stampClass = 'stamp', children, className = '' }: { r: Receipt; stamp: string; stampClass?: string; children?: ReactNode; className?: string }) {
  const initials = r.s.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <article className={`receipt ${className}`} aria-label={`Receipt ${r.id} from ${r.s}`}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div className="row" style={{ gap: 12 }}>
          <span style={{ width: 44, height: 44, borderRadius: 14, background: '#DDF36A', color: '#0F2A1D', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, flex: 'none' }}>{initials}</span>
          <div className="col" style={{ gap: 2 }}>
            <span style={{ fontWeight: 800, fontSize: 17 }}>{r.s}</span>
            <span className="muted" style={{ fontSize: 13 }}>Sealed on QoreChain</span>
          </div>
        </div>
        <span className={stampClass}>{stamp}</span>
      </div>
      <div className="meta">
        <div><span className="k">Receipt</span><span className="mono" style={{ fontSize: 13 }}>{r.id.replace(/^SLD-\d{4}-/, '')}</span></div>
        <div><span className="k">Date</span><span className="mono" style={{ fontSize: 13 }}>{formatWhen(r.t)}</span></div>
        <div><span className="k">Buyer</span><span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.b || '—'}</span></div>
      </div>
      <div className="items">
        {r.items.map((it, i) => (
          <div className="it" key={i}>
            <span>{it.n} <span className="muted">× {it.q}</span></span>
            <span className="num" style={{ fontWeight: 700 }}>{formatNaira(it.q * it.p)}</span>
          </div>
        ))}
      </div>
      <div className="total-row">
        <span style={{ fontWeight: 700 }}>Total · {PAID_BY_LABEL[r.m]}</span>
        <span className="big-money">{formatNaira(receiptTotal(r))}</span>
      </div>
      {children}
    </article>
  );
}
