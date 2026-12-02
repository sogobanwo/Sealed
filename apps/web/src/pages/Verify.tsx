import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { formatNaira, parseVerifyLink, shortHash, verifyReceipt, type ChainTx, type VerifyResult, type VerifyLink, type CheckState } from '@sealed/core';
import { explorerTxUrl, isDemoHash, lookupTx, TxLookupError } from '@sealed/chain';
import { Logo } from '../components/brand.tsx';
import { Icon, Rings } from '../components/icons.tsx';
import { ReceiptCard, formatWhen } from '../components/ReceiptCard.tsx';
import { ThemeButton } from '../components/shell.tsx';
import { getConfig } from '../lib/app.ts';
import { href } from '../lib/router.ts';

type Phase =
  | { kind: 'loading' }
  | { kind: 'bad_link'; message: string }
  | { kind: 'pending'; link: VerifyLink; tries: number }
  | { kind: 'offline'; link: VerifyLink; message: string }
  | { kind: 'done'; link: VerifyLink; result: VerifyResult; tx: ChainTx | null };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function report(txHash: string, status: string) {
  const cfg = getConfig();
  try {
    await fetch(`${cfg.apiBase}/api/checks`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ txHash, status }) });
  } catch { /* no server */ }
}

function Check({ state, children, tone = 'ok' }: { state: CheckState; children: ReactNode; tone?: 'ok' | 'pq' }) {
  const ok = state === 'pass';
  const bg = ok ? (tone === 'pq' ? 'var(--pq-soft)' : 'var(--primary-soft)') : state === 'fail' ? 'var(--red-soft)' : 'var(--amber-soft)';
  const col = ok ? (tone === 'pq' ? 'var(--pq-ink)' : 'var(--primary-ink)') : state === 'fail' ? 'var(--red-ink-2)' : 'var(--amber-ink)';
  return (
    <li style={state === 'fail' ? { color: 'var(--red-ink)' } : undefined}>
      <span className="ck" style={{ background: bg }}>
        {ok ? (
          <svg width="14" height="14" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path className="a-draw" pathLength={1} d="M4 9.5l3.2 3.2L14 6" stroke={col} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : state === 'fail' ? (
          <Icon name="x" size={13} color={col} width={2.6} />
        ) : (
          <span style={{ fontWeight: 800, color: col, fontSize: 13 }}>?</span>
        )}
      </span>
      <span className="grow">{children}</span>
      <span className="sr-only">{ok ? 'passed' : state === 'fail' ? 'failed' : 'could not be checked'}</span>
    </li>
  );
}

const COPY: Record<VerifyResult['status'], { tone: 'ok' | 'bad' | 'wait'; title: string; sub: (r: VerifyLink, res: VerifyResult) => string }> = {
  verified: { tone: 'ok', title: 'Verified receipt', sub: (l) => `Issued by ${l.receipt.s} on ${formatWhen(l.receipt.t)}. Nothing has been changed since the seller sealed it.` },
  tampered: { tone: 'bad', title: "Don't trust this receipt", sub: (l, res) => (res.signedTotal !== undefined && res.signedTotal !== res.shownTotal ? `Someone changed the amount after ${l.receipt.s} sealed it.` : `Someone changed this receipt after ${l.receipt.s} sealed it.`) },
  wrong_signer: { tone: 'bad', title: "Don't trust this receipt", sub: (l) => `It was not sealed by the wallet that ${l.receipt.s} claims to use.` },
  not_hybrid: { tone: 'wait', title: 'Partly verified', sub: () => 'The receipt matches its seal, but the post-quantum signature could not be confirmed on QoreChain.' },
  not_found: { tone: 'bad', title: "Don't trust this receipt", sub: () => 'There is no matching seal on QoreChain. Ask the seller to send the receipt again.' },
  failed_tx: { tone: 'bad', title: "Don't trust this receipt", sub: () => 'The seal transaction was rejected by QoreChain, so this receipt was never sealed.' },
};

export function VerifyPage({ payload }: { payload: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });

  useEffect(() => {
    let alive = true;
    (async () => {
      let link: VerifyLink;
      try {
        link = parseVerifyLink(payload);
      } catch (e) {
        setPhase({ kind: 'bad_link', message: (e as Error).message });
        return;
      }
      const cfg = getConfig();
      // A freshly sealed receipt can take a few seconds to show up; retry before saying "not found".
      for (let tries = 0; tries < 6 && alive; tries++) {
        let tx: ChainTx | null;
        try {
          tx = await lookupTx(cfg.network, link.txHash, { apiBase: cfg.apiBase, useProxy: cfg.useProxy });
        } catch (e) {
          if (!alive) return;
          setPhase({ kind: 'offline', link, message: e instanceof TxLookupError ? e.message : 'Could not reach QoreChain.' });
          return;
        }
        if (tx || tries === 5) {
          const result = await verifyReceipt(link.receipt, tx);
          if (!alive) return;
          setPhase({ kind: 'done', link, result, tx });
          // Phones only allow vibration after the user has touched the page.
          const canBuzz = 'vibrate' in navigator && (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
          if (canBuzz) navigator.vibrate(result.status === 'verified' ? 30 : result.status === 'tampered' ? [30, 60, 30] : 0);
          void report(link.txHash, result.status);
          return;
        }
        setPhase({ kind: 'pending', link, tries: tries + 1 });
        await sleep(2500);
      }
    })();
    return () => { alive = false; };
  }, [payload]);

  if (phase.kind === 'loading' || phase.kind === 'pending') {
    return (
      <div className="vpage">
        <section className="vhero wait" style={{ paddingBottom: 72 }}>
          <Header />
          <div className="col" style={{ alignItems: 'center', gap: 12, textAlign: 'center', paddingTop: 10 }}>
            <span className="vicon" style={{ background: '#F5B83D' }}><svg className="spin" width="40" height="40" viewBox="0 0 22 22" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="8.5" stroke="#3B2A06" strokeOpacity=".3" strokeWidth="2.5" /><path d="M11 2.5a8.5 8.5 0 018.5 8.5" stroke="#3B2A06" strokeWidth="2.5" strokeLinecap="round" /></svg></span>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>Checking QoreChain…</h1>
            <p style={{ margin: 0, color: '#F3E1B6', fontSize: 15 }}>{phase.kind === 'pending' ? 'This receipt was sealed moments ago. Still confirming, retrying…' : 'Reading the seal and both signatures.'}</p>
          </div>
        </section>
        <div className="vbody">
          <div className="card col" style={{ padding: 22, gap: 12 }} aria-hidden="true">
            <div className="skeleton" style={{ width: '50%', height: 28 }} />
            <div className="skeleton" />
            <div className="skeleton" style={{ width: '80%' }} />
          </div>
        </div>
      </div>
    );
  }

  if (phase.kind === 'bad_link') {
    return (
      <div className="vpage">
        <section className="vhero bad"><Header /><Hero icon="x" title="This isn't a Sealed receipt" sub={phase.message} /></section>
        <div className="vbody"><a className="btn btn-ink btn-lg" href={href('/verify')}>Scan another receipt</a></div>
      </div>
    );
  }

  if (phase.kind === 'offline') {
    return (
      <div className="vpage">
        <section className="vhero wait"><Header /><Hero icon="warn" title="Can't check right now" sub={phase.message} /></section>
        <div className="vbody">
          <ReceiptCard r={phase.link.receipt} stamp="NOT CHECKED" stampClass="pill pill-warn" />
          <button type="button" className="btn btn-ink btn-lg" onClick={() => location.reload()}>Try again</button>
        </div>
      </div>
    );
  }

  const { link, result, tx } = phase;
  const c = COPY[result.status];
  const cfg = getConfig();
  const demo = isDemoHash(link.txHash);
  return (
    <div className="vpage">
      <section className={`vhero ${c.tone}`}>
        <Header checked />
        <Hero icon={c.tone === 'ok' ? 'check' : c.tone === 'bad' ? 'x' : 'warn'} title={c.title} sub={c.sub(link, result)} tone={c.tone} />
      </section>
      <div className="vbody">
        {result.status === 'tampered' && result.signedTotal !== undefined && result.signedTotal !== result.shownTotal && (
          <div className="compare a-up d3">
            <div style={{ background: 'var(--red-wash-2)' }}>
              <div className="col"><span className="label" style={{ color: 'var(--red-ink)' }}>Shown on this copy</span><span className="muted" style={{ fontSize: 13 }}>What you were sent</span></div>
              <span className="num a-shake d8" style={{ fontSize: 24, fontWeight: 800, color: 'var(--red-ink)', textDecoration: 'line-through', textDecorationThickness: 2 }}>{formatNaira(result.shownTotal)}</span>
            </div>
            <div style={{ background: 'var(--ok-wash)' }}>
              <div className="col"><span className="label" style={{ color: 'var(--primary-ink)' }}>Seller sealed</span><span className="muted" style={{ fontSize: 13 }}>Recorded on QoreChain</span></div>
              <span className="num" style={{ fontSize: 24, fontWeight: 800 }}>{formatNaira(result.signedTotal)}</span>
            </div>
          </div>
        )}
        {result.status === 'verified' && <ReceiptCard r={link.receipt} stamp="VERIFIED" className="a-up d2" />}
        <ul className="checks a-up d4">
          <Check state={result.checks.onChain}>The seal exists on QoreChain</Check>
          <Check state={result.checks.signer}>Signed by the seller's wallet <span className="mono muted" style={{ fontSize: 12, marginLeft: 6 }}>{shortHash(link.receipt.a, 7, 4)}</span></Check>
          <Check state={result.checks.pqc} tone="pq">Post-quantum signature valid <b style={{ fontSize: 12, color: 'var(--pq-ink)', marginLeft: 6 }}>ML-DSA-87</b></Check>
          <Check state={result.checks.contents}>Items and amount unchanged</Check>
        </ul>
        {demo && <p className="notice notice-warn" style={{ margin: 0 }}><Icon name="info" size={18} color="var(--amber-icon)" />Demo receipt: it was sealed in Sealed's demo mode, not on QoreChain.</p>}
        {result.status === 'verified' && (
          <p className="notice notice-warn" style={{ margin: 0 }}>
            <Icon name="warn" size={18} color="var(--amber-icon)" />
            This proves the seller issued this exact receipt. It is not a bank alert: payments are confirmed in your bank app.
          </p>
        )}
        {result.status !== 'verified' ? (
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>Ask {link.receipt.s} to send the receipt again from their Sealed app.</p>
        ) : null}
        {tx && !demo && (
          <a className="btn btn-ghost btn-lg" href={explorerTxUrl(cfg.network, tx.hash)} target="_blank" rel="noreferrer">View proof on QoreChain <Icon name="external" size={16} /></a>
        )}
        <a className="btn btn-ink btn-lg a-press" href={href('/verify')}>Scan another receipt</a>
        <p className="muted mono" style={{ fontSize: 11, textAlign: 'center', margin: 0 }}>tx {shortHash(link.txHash, 10, 6)} · fp {shortHash(result.fingerprint, 8, 4)}</p>
      </div>
    </div>
  );
}

function Header({ checked }: { checked?: boolean }) {
  return (
    <header className="row" style={{ height: 44, justifyContent: 'space-between', position: 'relative', maxWidth: 560, width: '100%', margin: '0 auto' }}>
      <a href={href('/')} aria-label="Sealed home"><Logo size={21} onDark /></a>
      <span className="row" style={{ gap: 8 }}>
        {checked && <span className="pill pill-lime">Checked {new Date().toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}</span>}
        <ThemeButton />
      </span>
    </header>
  );
}

function Hero({ icon, title, sub, tone = 'bad' }: { icon: 'check' | 'x' | 'warn'; title: string; sub: string; tone?: 'ok' | 'bad' | 'wait' }) {
  const bg = tone === 'ok' ? '#DDF36A' : tone === 'bad' ? '#FB7185' : '#F5B83D';
  const fg = tone === 'ok' ? '#0F2A1D' : tone === 'bad' ? '#4C0519' : '#3B2A06';
  return (
    <div className="col" style={{ alignItems: 'center', gap: 12, textAlign: 'center', position: 'relative', paddingTop: 10, maxWidth: 520, margin: '0 auto' }}>
      <Rings size={360} color={tone === 'bad' ? '#FDA4AF' : '#DDF36A'} style={{ left: '50%', top: -40, transform: 'translateX(-50%)' }} />
      <span className={`vicon ${tone === 'bad' ? 'a-shake' : 'a-pop'}`} style={{ background: bg, position: 'relative' }}>
        {icon === 'check' ? (
          <svg width="50" height="50" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path className="a-draw" pathLength={1} d="M5.5 12.5l4 4 9-9.5" stroke={fg} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : (
          <Icon name={icon} size={44} color={fg} width={2.8} />
        )}
      </span>
      <h1 className="a-up d1" style={{ margin: 0, fontSize: 30, lineHeight: '36px', fontWeight: 800, letterSpacing: '-0.03em', position: 'relative' }}>{title}</h1>
      <p className="a-up d2" style={{ margin: 0, fontSize: 15, lineHeight: '22px', color: tone === 'ok' ? '#B7C9BE' : tone === 'bad' ? '#FECDD3' : '#F3E1B6', position: 'relative' }}>{sub}</p>
    </div>
  );
}
