import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { buildVerifyUrl, type Receipt } from '@sealed/core';
import { Logo, QrCode } from '../components/brand.tsx';
import { Footer } from '../components/Footer.tsx';
import { Diamond, Icon, Rings, type IconName } from '../components/icons.tsx';
import { ThemeButton } from '../components/shell.tsx';
import { href } from '../lib/router.ts';

const PEOPLE = [
  { role: 'Traders', img: 'photos/trader.jpg', alt: 'Trader sitting at her stall under an umbrella', d: 'Seal each sale in one tap and stop arguments over edited screenshots.' },
  { role: 'Buyers', img: 'photos/buyer.jpg', alt: 'Customer tapping her phone to pay at a counter', d: 'Scan the QR and know the receipt is exactly what the seller issued.' },
  { role: 'Riders', img: 'photos/rider.jpg', alt: 'Delivery rider on his motorbike', d: 'Show the sealed receipt at drop-off so nobody disputes the order.' },
];

const STEPS: { n: string; t: string; d: string; bg: string; icon: IconName }[] = [
  { n: '01', t: 'Seal the sale', d: 'Tap items into the cart, check the total, and seal it with your QoreX wallet. ECDSA and ML-DSA-87 sign it together.', bg: 'var(--primary-soft)', icon: 'cart' },
  { n: '02', t: 'Share the QR', d: 'Send it on WhatsApp, print it, or show it on your screen. The link carries the receipt; the chain keeps its fingerprint.', bg: 'var(--t2)', icon: 'qr' },
  { n: '03', t: 'Buyer scans', d: 'Any phone camera opens the result. Green means it is exactly what you issued. Red shows what was changed.', bg: 'var(--pq-soft)', icon: 'shield' },
];

const FAQ = [
  ['Is a verified receipt proof that I was paid?', 'No. It proves the seller issued this exact receipt and nobody changed it. Sellers should check their bank app before they seal a sale.'],
  ['Does the buyer need an app or a wallet?', 'No. The QR opens a web page in any phone browser. Only the seller needs the QoreX wallet.'],
  ['Who can see my sale?', 'Only a fingerprint of the receipt and its total are written on QoreChain. The items and names travel inside the link you share with the buyer.'],
  ['What does it cost?', 'On testnet, sealing a receipt sends 0.001 test QOR to yourself plus a small gas fee, paid with free test QOR from the faucet.'],
];

const SAMPLE: Receipt = {
  v: 1, id: 'SLD-2026-0043', s: 'Mama Ngozi Provisions', a: 'qor1demo0000000000000000000000', b: 'Ada Okafor',
  items: [{ n: 'Rice, 50kg bag', q: 2, p: 4_500_000 }, { n: 'Groundnut oil, 5L', q: 1, p: 850_000 }], m: 'transfer', t: 1_796_166_000, c: 'qorechain-diana',
};

function Check({ children }: { children: ReactNode }) {
  return (
    <span className="row" style={{ gap: 8 }}>
      <span style={{ width: 24, height: 24, borderRadius: 8, background: 'var(--primary-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={13} color="var(--primary-ink)" width={2.8} /></span>
      {children}
    </span>
  );
}

export function LandingPage() {
  const sampleUrl = useMemo(() => buildVerifyUrl('https://sealed.example', SAMPLE, 'DEMOSAMPLE00000000'), []);
  return (
    <div>
      <header className="wrap l-head">
        <a href={href('/')} aria-label="Sealed home"><Logo size={26} /></a>
        <nav className="l-nav" aria-label="Sections">
          <a href="#how" onClick={(e) => { e.preventDefault(); document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }); }}>How it works</a>
          <a href="#pq" onClick={(e) => { e.preventDefault(); document.getElementById('pq')?.scrollIntoView({ behavior: 'smooth' }); }}>Why post-quantum</a>
          <a href="#faq" onClick={(e) => { e.preventDefault(); document.getElementById('faq')?.scrollIntoView({ behavior: 'smooth' }); }}>FAQ</a>
        </nav>
        <span className="grow show-sm" />
        <ThemeButton />
        <a href={href('/verify')} className="hide-sm" style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)' }}>Verify a receipt</a>
        <a href={href('/app')} className="btn btn-ink btn-sm a-press">Open the app</a>
      </header>

      <section className="wrap hero">
        <div className="col" style={{ flex: '1 1 480px', gap: 26 }}>
          <span className="a-up row" style={{ alignSelf: 'flex-start', gap: 8, height: 34, padding: '0 14px 0 6px', borderRadius: 999, background: 'var(--surface)', border: '1px solid var(--line)', fontSize: 13, fontWeight: 700 }}>
            <span className="pill pill-pq" style={{ height: 24 }}>ML-DSA-87</span>Post-quantum receipts on QoreChain
          </span>
          <h1 className="a-up d1">Receipts nobody <span style={{ whiteSpace: 'nowrap', position: 'relative' }}>can fake<span style={{ color: 'var(--primary-ink)' }}>.</span>
            <svg width="100%" height="18" viewBox="0 0 300 18" preserveAspectRatio="none" fill="none" aria-hidden="true" style={{ position: 'absolute', left: 0, bottom: -10 }}><path d="M4 12c60-8 180-10 292-4" stroke="#DDF36A" strokeWidth="8" strokeLinecap="round" /></svg></span>
          </h1>
          <p className="a-up d2 ink2" style={{ margin: 0, maxWidth: 520, fontSize: 19, lineHeight: '29px' }}>Seal every sale with a post-quantum signature. Your buyer scans the QR with any phone camera and sees at once if the receipt is real, or exactly what was changed.</p>
          <div className="row a-up d3" style={{ gap: 12, flexWrap: 'wrap' }}>
            <a href={href('/app')} className="btn btn-primary btn-lg a-press a-shine">Seal your first receipt <Icon name="arrow" size={18} color="#FFFFFF" width={2.2} /></a>
            <a href={href('/verify')} className="btn btn-ghost btn-lg a-press">Check a receipt</a>
          </div>
          <div className="row a-up d4 ink2" style={{ gap: 22, flexWrap: 'wrap', fontSize: 14, fontWeight: 600 }}>
            <Check>Any phone camera</Check><Check>No app for buyers</Check><Check>Checked on QoreChain</Check>
          </div>
        </div>
        <div className="hero-visual">
          <div className="photo a-fade d2" style={{ position: 'absolute', left: 60, right: 0, top: 0, bottom: 40, borderRadius: 36 }}>
            <img className="a-zoom" src="photos/hero.jpg" alt="Tomato seller smiling at her phone at a market stall" />
          </div>
          <div className="float-card a-float row" style={{ right: -12, top: 36, gap: 12, padding: '12px 16px 12px 12px' }}>
            <span style={{ width: 40, height: 40, borderRadius: 13, background: '#DDF36A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={22} color="#0F2A1D" width={2.6} /></span>
            <span className="col"><strong style={{ fontSize: 14 }}>Verified by buyer</strong><span className="muted" style={{ fontSize: 12 }}>Ada scanned receipt 0043</span></span>
          </div>
          <article className="float-card a-float2 col" style={{ left: 0, bottom: 0, width: 300, padding: 20, gap: 12, borderRadius: 26 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}><strong style={{ fontSize: 14 }}>Mama Ngozi Provisions</strong><span className="stamp" style={{ fontSize: 10 }}>SEALED</span></div>
            <div className="row" style={{ gap: 12 }}>
              <QrCode text={sampleUrl} size={76} label="Sample receipt QR code" />
              <div className="col" style={{ gap: 4 }}><span className="muted" style={{ fontSize: 12 }}>Rice × 2 · Oil × 1</span><span className="num" style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em' }}>₦98,500</span></div>
            </div>
          </article>
          <span className="float-card a-float row" style={{ right: 24, bottom: 72, gap: 10, padding: '10px 14px', borderRadius: 16 }}><Diamond size={12} /><strong style={{ fontSize: 13 }}>ML-DSA-87 ✓</strong></span>
        </div>
      </section>

      <section className="forest" style={{ padding: '88px 0' }}>
        <div className="wrap row" style={{ flexWrap: 'wrap', gap: 48 }}>
          <div className="col" style={{ flex: '1 1 440px', gap: 18 }}>
            <span className="eyebrow" style={{ color: '#DDF36A' }}>The problem</span>
            <h2 className="h2 a-up d1">A screenshot proves nothing.</h2>
            <p className="soft" style={{ margin: 0, fontSize: 18, lineHeight: '28px', maxWidth: 520 }}>Editing apps can turn out a "transfer successful" screen or a receipt with any amount, name and date. Sellers lose goods, and buyers can't prove what they paid for. Sealed makes every receipt checkable by anyone.</p>
          </div>
          <div className="a-up d3" style={{ flex: '1 1 440px', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 16 }}>
            <div style={{ borderRadius: 24, background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.12)', padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#FDA4AF' }}>Edited screenshot</span><span className="num" style={{ fontSize: 30, fontWeight: 800 }}>₦985,000</span><span className="soft" style={{ fontSize: 14 }}>Looks real. No way to check it.</span>
            </div>
            <div style={{ borderRadius: 24, background: '#DDF36A', color: '#0F2A1D', padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 800 }}>Sealed receipt</span><span className="num" style={{ fontSize: 30, fontWeight: 800 }}>₦98,500</span><span style={{ fontSize: 14 }}>Change one digit and the check turns red.</span>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap section col" style={{ gap: 40 }}>
        <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24 }}>
          <div className="col" style={{ gap: 14, maxWidth: 620 }}><span className="eyebrow">Who it's for</span><h2 className="h2 a-up d1">Made for the people who keep markets moving.</h2></div>
          <p className="ink2" style={{ margin: 0, maxWidth: 380, fontSize: 16, lineHeight: '25px' }}>Traders who sell on trust, buyers who pay by transfer, and riders who carry goods between them.</p>
        </div>
        <div className="steps3">
          {PEOPLE.map((p) => (
            <article key={p.role} className="col a-up d2" style={{ gap: 16 }}>
              <div className="photo" style={{ height: 400, borderRadius: 28 }}><img className="a-zoom" src={p.img} alt={p.alt} loading="lazy" /></div>
              <div className="col" style={{ gap: 6, padding: '0 4px' }}><span className="pill pill-ok" style={{ alignSelf: 'flex-start' }}>{p.role}</span><p className="ink2" style={{ margin: 0, fontSize: 16, lineHeight: '24px' }}>{p.d}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section id="how" className="wrap section col" style={{ gap: 44 }}>
        <div className="col" style={{ gap: 14 }}><span className="eyebrow">How it works</span><h2 className="h2 a-up d1">Seal, share, scan.</h2></div>
        <div className="steps3">
          {STEPS.map((s) => (
            <article key={s.n} className="card col a-up d2 a-lift" style={{ padding: 28, gap: 18, borderRadius: 28 }}>
              <div style={{ height: 168, borderRadius: 20, background: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={s.icon} size={72} width={1.5} color="var(--ink)" /></div>
              <span className="mono" style={{ fontSize: 13, color: 'var(--primary-ink)', fontWeight: 600 }}>{s.n}</span>
              <h3 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>{s.t}</h3>
              <p className="ink2" style={{ margin: 0, fontSize: 15, lineHeight: '23px' }}>{s.d}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="pq" className="wrap section">
        <div className="card a-up row" style={{ padding: 48, flexWrap: 'wrap', gap: 48, borderColor: 'var(--pq-line)', background: 'var(--pq-wash)', borderRadius: 28 }}>
          <div className="col" style={{ flex: '1 1 420px', gap: 16 }}>
            <span className="eyebrow" style={{ color: 'var(--pq-ink)' }}>Why post-quantum</span>
            <h2 className="h2">Built before Q-Day.</h2>
            <p className="ink2" style={{ margin: 0, fontSize: 17, lineHeight: '27px' }}>Large quantum computers are expected to break ECDSA, the signature most wallets use today. Every Sealed receipt also carries an ML-DSA-87 signature, the NIST post-quantum standard (FIPS 204), and QoreChain checks both before anything is recorded.</p>
          </div>
          <div className="col" style={{ flex: '1 1 380px', gap: 20 }}>
            <div className="col" style={{ gap: 8 }}><div className="row" style={{ justifyContent: 'space-between', fontSize: 14, fontWeight: 700 }}><span>ECDSA · classical</span><span className="mono">64 B</span></div><div className="bar"><span className="a-bar" style={{ width: '2%', minWidth: 12, background: 'var(--ink)' }} /></div></div>
            <div className="col" style={{ gap: 8 }}><div className="row" style={{ justifyContent: 'space-between', fontSize: 14, fontWeight: 700, color: 'var(--pq-ink-2)' }}><span>ML-DSA-87 · post-quantum</span><span className="mono">4,627 B</span></div><div className="bar"><span className="a-bar" style={{ width: '100%', background: '#6D5BF0' }} /></div></div>
            <p className="ink2" style={{ margin: 0, fontSize: 14 }}>A receipt is only verified when <b style={{ color: 'var(--ink)' }}>both</b> signatures pass.</p>
          </div>
        </div>
      </section>

      <section className="wrap section" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        <div className="forest a-up a-lift col" style={{ borderRadius: 28, padding: '16px 16px 40px', gap: 18 }}>
          <div className="photo hide-sm" style={{ height: 260, borderRadius: 20 }}><img className="a-zoom" src="photos/seller-card.jpg" alt="Shop owner handing a customer her bags" loading="lazy" /></div>
          <div className="col" style={{ padding: '0 24px', gap: 18 }}>
            <span className="eyebrow" style={{ color: '#DDF36A' }}>For sellers</span>
            <h3 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em' }}>Look as trusted as a big shop.</h3>
            <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 16, lineHeight: '24px', color: '#D5E2DA' }}>
              <li>Tap items into the cart, or type the sale in plain words.</li><li>Seal it with your QoreX wallet in one tap.</li><li>See every receipt, and every check a buyer made.</li>
            </ul>
            <a href={href('/app')} className="btn btn-lime a-press" style={{ alignSelf: 'flex-start' }}>Open the seller app</a>
          </div>
        </div>
        <div className="a-up d2 a-lift col" style={{ borderRadius: 28, padding: '16px 16px 40px', gap: 18, background: '#DDF36A', color: '#0F2A1D' }}>
          <div className="photo hide-sm" style={{ height: 260, borderRadius: 20 }}><img className="a-zoom" src="photos/buyer-card.jpg" alt="Buyer scanning a QR code with her phone" loading="lazy" /></div>
          <div className="col" style={{ padding: '0 24px', gap: 18 }}>
            <span className="eyebrow" style={{ color: '#3B4A12' }}>For buyers</span>
            <h3 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em' }}>Know it's real in one scan.</h3>
            <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 16, lineHeight: '24px' }}>
              <li>Point your normal camera at the QR. No app, no wallet.</li><li>Green: it's exactly what the seller issued.</li><li>Red: you see which amount or item was changed.</li>
            </ul>
            <a href={href('/verify')} className="btn a-press" style={{ alignSelf: 'flex-start', background: '#0F2A1D', color: '#FFFFFF' }}>Check a receipt</a>
          </div>
        </div>
      </section>

      <section id="faq" className="wrap section row" style={{ flexWrap: 'wrap', gap: 48, alignItems: 'flex-start' }}>
        <div className="col" style={{ flex: '1 1 300px', gap: 14 }}><span className="eyebrow">FAQ</span><h2 className="h2">Straight answers.</h2></div>
        <div className="col" style={{ flex: '2 1 560px', gap: 12 }}>
          {FAQ.map(([q, a]) => (
            <details key={q} className="card faq a-up d2">
              <summary>{q}<span className="plus" aria-hidden="true">+</span></summary>
              <p className="ink2" style={{ margin: '0 0 20px', fontSize: 15, lineHeight: '23px' }}>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="wrap section">
        <div className="a-up row" style={{ borderRadius: 32, background: 'var(--primary)', color: '#FFFFFF', padding: '64px 48px', flexWrap: 'wrap', justifyContent: 'space-between', gap: 32, position: 'relative', overflow: 'hidden' }}>
          <Rings size={480} style={{ right: -120, top: -140 }} />
          <div className="col" style={{ gap: 12, position: 'relative', maxWidth: 620 }}>
            <h2 className="h2">Seal your first receipt tonight.</h2>
            <p style={{ margin: 0, fontSize: 17, lineHeight: '26px', color: '#D5EFDF' }}>Free on QoreChain testnet. Connect QoreX, get test QOR from the faucet, and sell. No wallet yet? Try demo mode.</p>
          </div>
          <a href={href('/app')} className="btn btn-lime btn-lg a-press a-shine" style={{ position: 'relative' }}>Open the app</a>
        </div>
      </section>
      <Footer />
    </div>
  );
}
