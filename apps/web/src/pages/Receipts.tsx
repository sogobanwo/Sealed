import { useEffect, useState } from 'react';
import { formatNaira, formatNairaCompact, receiptTotal } from '@sealed/core';
import { Icon } from '../components/icons.tsx';
import { formatWhen } from '../components/ReceiptCard.tsx';
import { AppShell, MobileHead } from '../components/shell.tsx';
import { getConfig } from '../lib/app.ts';
import { href, navigate } from '../lib/router.ts';
import { useStore, type SavedReceipt } from '../lib/store.ts';

interface Checks { [txHash: string]: { verified: number; tampered: number; other: number } }

function startOfDay(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function ReceiptsPage() {
  const receipts = useStore((s) => s.receipts);
  const [filter, setFilter] = useState<'today' | 'week' | 'all'>('all');
  const [q, setQ] = useState('');
  const [checks, setChecks] = useState<Checks | null>(null);

  useEffect(() => {
    if (!receipts.length) return;
    const cfg = getConfig();
    fetch(`${cfg.apiBase}/api/checks?tx=${receipts.slice(0, 200).map((r) => r.txHash).join(',')}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => c && setChecks(c as Checks))
      .catch(() => setChecks(null));
  }, [receipts.length]);

  const today = startOfDay();
  const todays = receipts.filter((r) => r.createdAt >= today);
  const since = filter === 'today' ? today : filter === 'week' ? today - 6 * 86_400_000 : 0;
  const shown = receipts.filter((r) => r.createdAt >= since && `${r.receipt.b ?? ''} ${r.receipt.id}`.toLowerCase().includes(q.toLowerCase()));
  const totalChecks = checks ? Object.values(checks).reduce((t, c) => t + c.verified + c.tampered + c.other, 0) : null;
  const caught = checks ? Object.values(checks).reduce((t, c) => t + c.tampered, 0) : null;
  const status = (r: SavedReceipt) => {
    const c = checks?.[r.txHash];
    if (c?.tampered) return { label: 'Edited copy caught', cls: 'pill pill-bad' };
    if (r.demo) return { label: 'Demo', cls: 'pill pill-warn' };
    if (!r.height) return { label: 'Confirming', cls: 'pill pill-warn' };
    return { label: 'Sealed', cls: 'pill pill-ok' };
  };
  const checkText = (r: SavedReceipt) => {
    const c = checks?.[r.txHash];
    if (!c) return checks ? '—' : '';
    const n = c.verified + c.tampered + c.other;
    return c.tampered ? `${c.verified} passed, ${c.tampered} edited` : `${n} check${n === 1 ? '' : 's'}`;
  };

  return (
    <AppShell active="receipts">
      <MobileHead />
      <header className="topbar">
        <div className="col grow" style={{ gap: 2, minWidth: 220 }}>
          <h1 className="h1 a-up">Receipts</h1>
          <span className="muted" style={{ fontSize: 14 }}>Every receipt you sealed, and every time a buyer checked one</span>
        </div>
        <a className="btn btn-primary btn-sm a-press a-shine hide-sm" href={href('/app')}><Icon name="plus" size={16} color="#FFFFFF" width={2.4} />New sale</a>
      </header>
      <div className="stats">
        <div className="stat forest a-up d1"><span style={{ fontSize: 13, fontWeight: 600, color: '#B7C9BE' }}>Sealed today</span><span className="v">{todays.length}</span><span className="pill pill-lime" style={{ alignSelf: 'flex-start' }}>{receipts.length} in total</span></div>
        <div className="stat card a-up d2"><span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>Value sealed today</span><span className="v">{formatNairaCompact(todays.reduce((t, r) => t + receiptTotal(r.receipt), 0))}</span><span className="muted" style={{ fontSize: 13 }}>{todays.length ? `Average ${formatNaira(Math.round(todays.reduce((t, r) => t + receiptTotal(r.receipt), 0) / todays.length / 100) * 100)}` : 'No sales yet today'}</span></div>
        <div className="stat card a-up d3"><span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>Buyer checks</span><span className="v">{totalChecks ?? '—'}</span><span className="muted" style={{ fontSize: 13 }}>{totalChecks === null ? 'Needs the Sealed server' : 'Scans of your QR codes'}</span></div>
        <div className="stat card a-up d4" style={{ borderColor: 'var(--red-line)', background: 'var(--red-wash)' }}><span style={{ fontSize: 13, fontWeight: 600, color: 'var(--red-ink)' }}>Edited receipts caught</span><span className="v" style={{ color: 'var(--red-ink)' }}>{caught ?? '—'}</span><span style={{ fontSize: 13, color: 'var(--red-ink)' }}>Copies changed after sealing</span></div>
      </div>
      <section className="card a-up d5" style={{ padding: '20px 8px 8px' }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', padding: '0 16px 18px' }}>
          <div className="chips" role="group" aria-label="Period">
            {(['today', 'week', 'all'] as const).map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'today' ? 'Today' : f === 'week' ? 'This week' : 'All'}</button>
            ))}
          </div>
          <label className="search" style={{ height: 44, width: 260, maxWidth: '100%', background: 'var(--surface-2)' }}>
            <Icon name="search" size={16} color="var(--muted)" />
            <input aria-label="Search receipts" placeholder="Buyer or receipt no." value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {shown.length === 0 ? (
          <div className="empty">
            <Icon name="receipts" size={40} color="var(--muted)" width={1.5} />
            <strong>{receipts.length ? 'No receipts match' : 'No receipts yet'}</strong>
            <span className="muted">{receipts.length ? 'Try another filter.' : 'Seal your first sale and it will show up here.'}</span>
            {!receipts.length && <a className="btn btn-primary btn-sm" href={href('/app')}>Start a sale</a>}
          </div>
        ) : (
          <>
            <div className="table-wrap hide-sm">
              <table className="list">
                <thead><tr><th>Receipt</th><th>Buyer</th><th>Items</th><th>Time</th><th style={{ textAlign: 'right' }}>Total</th><th>Status</th><th>Checks</th></tr></thead>
                <tbody>
                  {shown.map((r) => {
                    const st = status(r);
                    return (
                      <tr key={r.txHash} className="click a-fade" onClick={() => navigate(`/r/${r.receipt.id}`)}>
                        <td className="mono" style={{ fontSize: 13 }}><a href={href(`/r/${r.receipt.id}`)} onClick={(e) => e.stopPropagation()}>{r.receipt.id.replace(/^SLD-\d{4}-/, 'SLD-')}</a></td>
                        <td style={{ fontWeight: 700 }}>{r.receipt.b || 'Walk-in'}</td>
                        <td className="muted" style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.receipt.items.map((i) => `${i.n}${i.q > 1 ? ` ×${i.q}` : ''}`).join(', ')}</td>
                        <td className="mono muted" style={{ fontSize: 13 }}>{formatWhen(r.receipt.t)}</td>
                        <td className="num" style={{ textAlign: 'right', fontWeight: 800 }}>{formatNaira(receiptTotal(r.receipt))}</td>
                        <td><span className={st.cls}>{st.label}</span></td>
                        <td className="muted">{checkText(r)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mlist show-sm" style={{ padding: '0 14px' }}>
              {shown.map((r) => {
                const st = status(r);
                return (
                  <a key={r.txHash} href={href(`/r/${r.receipt.id}`)}>
                    <span style={{ width: 42, height: 42, borderRadius: 13, background: 'var(--primary-soft)', color: 'var(--primary-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13, flex: 'none' }}>{(r.receipt.b || 'W').split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>
                    <span className="col grow"><strong style={{ fontSize: 15 }}>{r.receipt.b || 'Walk-in'}</strong><span className="muted" style={{ fontSize: 12 }}>{formatWhen(r.receipt.t)} · {st.label}</span></span>
                    <span className="num" style={{ fontWeight: 800 }}>{formatNaira(receiptTotal(r.receipt))}</span>
                  </a>
                );
              })}
            </div>
          </>
        )}
      </section>
    </AppShell>
  );
}
