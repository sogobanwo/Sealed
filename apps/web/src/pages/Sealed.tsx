import { useEffect, useState } from 'react';
import { formatNaira, receiptTotal, shortHash, type ChainTx } from '@sealed/core';
import { explorerTxUrl, lookupTx } from '@sealed/chain';
import { QrCode } from '../components/brand.tsx';
import { Diamond, Icon, Rings } from '../components/icons.tsx';
import { ReceiptCard } from '../components/ReceiptCard.tsx';
import { AppShell, MobileHead } from '../components/shell.tsx';
import { toast } from '../components/toast.tsx';
import { getConfig } from '../lib/app.ts';
import { href } from '../lib/router.ts';
import { copyText, downloadReceiptPng, whatsappUrl } from '../lib/share.ts';
import { findSaved, useStore } from '../lib/store.ts';

export function SealedPage({ id }: { id: string }) {
  useStore((s) => s.receipts); // re-render when the confirmation height arrives
  const saved = findSaved(decodeURIComponent(id));
  const cfg = getConfig();
  const [tx, setTx] = useState<ChainTx | null | undefined>(undefined);

  useEffect(() => {
    if (!saved) return;
    let alive = true;
    const tick = async () => {
      try {
        const t = await lookupTx(cfg.network, saved.txHash);
        if (alive) setTx(t);
        if (!t && alive) setTimeout(tick, 4000);
      } catch {
        if (alive) setTimeout(tick, 6000);
      }
    };
    void tick();
    return () => { alive = false; };
  }, [saved?.txHash]);

  if (!saved) {
    return (
      <AppShell active="receipts">
        <MobileHead />
        <div className="card empty">
          <h1 className="h1">Receipt not found on this device</h1>
          <p className="muted" style={{ margin: 0 }}>Receipts are kept in the browser that sealed them. The buyer's QR link still works anywhere.</p>
          <a className="btn btn-primary" href={href('/app/receipts')}>See your receipts</a>
        </div>
      </AppShell>
    );
  }
  const r = saved.receipt;
  const confirmed = tx ? tx.code === 0 : false;
  const share = async () => {
    if ('share' in navigator) {
      try {
        await navigator.share({ title: `Receipt ${r.id}`, text: `Your receipt from ${r.s}: ${formatNaira(receiptTotal(r))}. Check it's real:`, url: saved.url });
        return;
      } catch { /* cancelled: fall back to WhatsApp */ }
    }
    window.open(whatsappUrl(r, saved.url), '_blank', 'noopener');
  };

  return (
    <AppShell active="sale">
      <MobileHead />
      <nav aria-label="Breadcrumb" className="row hide-sm muted no-print" style={{ fontSize: 14, height: 40 }}>
        <a href={href('/app')} className="muted">New sale</a><span>/</span><span style={{ color: 'var(--ink)', fontWeight: 700 }}>{r.id}</span>
      </nav>
      <div className="row" style={{ alignItems: 'flex-start', gap: 28, flexWrap: 'wrap' }}>
        <section className="col no-print" style={{ flex: '1 1 420px', minWidth: 0, gap: 20 }}>
          <div className="forest a-up" style={{ borderRadius: 28, padding: 32, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Rings size={300} style={{ right: -80, bottom: -120 }} />
            <span className="a-pop" style={{ width: 64, height: 64, borderRadius: 20, background: '#DDF36A', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
              <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path className="a-draw" pathLength={1} d="M5.5 12.5l4 4 9-9.5" stroke="#0F2A1D" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            <h1 style={{ margin: 0, fontSize: 40, lineHeight: '44px', fontWeight: 800, letterSpacing: '-0.035em', position: 'relative' }}>Receipt <span style={{ color: '#DDF36A' }}>sealed.</span></h1>
            <p className="soft" style={{ margin: 0, maxWidth: 420, fontSize: 16, lineHeight: '24px', position: 'relative' }}>
              {r.b ? `${r.b} can` : 'Your buyer can'} scan the QR with any phone camera to check that you issued it and nothing was changed.
            </p>
            {saved.demo && <span className="pill pill-warn" style={{ alignSelf: 'flex-start', position: 'relative' }}>Demo mode: not on QoreChain</span>}
          </div>
          <button type="button" className="btn btn-primary btn-lg btn-block a-press a-shine" onClick={share}>
            <Icon name="whatsapp" size={22} color="#FFFFFF" width={2} />
            Send to {r.b || 'buyer'}{'share' in navigator ? '' : ' on WhatsApp'}
          </button>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
            <button type="button" className="btn btn-ghost a-press" onClick={() => downloadReceiptPng(r, saved.url, saved.txHash)}><Icon name="download" size={18} />PNG</button>
            <button type="button" className="btn btn-ghost a-press" onClick={async () => toast((await copyText(saved.url)) ? 'Link copied' : 'Could not copy')}><Icon name="copy" size={18} />Copy link</button>
            <button type="button" className="btn btn-ghost a-press" onClick={() => window.print()}><Icon name="print" size={18} />Print</button>
          </div>
          <div className="card proof a-up d4" style={{ padding: '8px 24px 18px' }}>
            <div className="row" style={{ justifyContent: 'space-between', height: 52 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>On-chain proof</h2>
              {tx === undefined ? <span className="pill pill-warn">Checking…</span> : confirmed ? <span className="pill pill-ok">Confirmed</span> : <span className="pill pill-warn">Waiting for the chain</span>}
            </div>
            <div className="r"><span className="muted">Transaction</span><span className="mono" style={{ fontSize: 13 }} title={saved.txHash}>{shortHash(saved.txHash, 8, 6)}</span></div>
            <div className="r"><span className="muted">Signed by</span><span className="mono" style={{ fontSize: 13 }}>{shortHash(r.a, 8, 4)}</span></div>
            <div className="r"><span className="muted">Block</span><span className="mono" style={{ fontSize: 13 }}>{(tx?.height ?? saved.height)?.toLocaleString('en-NG') ?? '—'}</span></div>
            <div className="r"><span className="muted">Fingerprint</span><span className="mono" style={{ fontSize: 13 }}>{shortHash(saved.fingerprint, 8, 4)}</span></div>
            <div className="r"><span className="muted">Contract</span><span className="mono" style={{ fontSize: 13 }}>{saved.demo ? 'demo' : shortHash(cfg.network.registry, 8, 4)}</span></div>
            <div className="r"><span style={{ color: 'var(--pq-ink)', fontWeight: 600 }}>ML-DSA-87 key</span><span className="mono" style={{ fontSize: 13, color: tx?.pqc === 'verified' ? 'var(--primary-ink)' : 'var(--muted)' }}>{tx?.pqc === 'verified' ? 'on file ✓' : tx?.pqc === 'failed' ? 'missing' : 'pending'}</span></div>
            {!saved.demo && <a href={explorerTxUrl(cfg.network, saved.txHash)} target="_blank" rel="noreferrer" style={{ fontSize: 14, fontWeight: 700 }}>View on QoreChain explorer ↗</a>}
          </div>
        </section>

        <ReceiptCard r={r} stamp="SEALED" className="a-up d2" >
          <div className="qr-box">
            <a href={saved.url} aria-label="Open the buyer's verify page"><QrCode text={saved.url} size={148} /></a>
            <div className="col" style={{ gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 800 }}>Scan to verify</span>
              <span className="ink2" style={{ fontSize: 13, lineHeight: '19px' }}>Works with any phone camera. No app or wallet needed.</span>
              <span className="pill pill-pq" style={{ alignSelf: 'flex-start' }}><Diamond size={8} />PQ · ML-DSA-87</span>
            </div>
          </div>
          <span className="mono muted" style={{ fontSize: 12, textAlign: 'center' }}>fingerprint {shortHash(saved.fingerprint, 6, 4)}</span>
        </ReceiptCard>
      </div>
      <a href={href('/app')} className="btn btn-ghost no-print" style={{ alignSelf: 'center' }}><Icon name="plus" size={16} />New sale</a>
    </AppShell>
  );
}
