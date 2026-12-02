import { useState } from 'react';
import { Logo } from './brand.tsx';
import { toast } from './toast.tsx';
import { href } from '../lib/router.ts';
import { getConfig } from '../lib/app.ts';

const COLS: { h: string; links: [string, string, boolean?][] }[] = [
  { h: 'Product', links: [['Seller app', href('/app')], ['Verify a receipt', href('/verify')], ['How it works', '#how'], ['Why post-quantum', '#pq']] },
  { h: 'Developers', links: [['GitHub repo', 'https://github.com/', true], ['README & docs', 'https://github.com/', true], ['QoreChain docs', 'https://docs.qorechain.io', true], ['Get test QOR', 'https://build.qorechain.io', true]] },
  { h: 'Hackathon', links: [['QoreChain Developer Fest', 'https://build.qorechain.io', true], ['Demo video', '#'], ['AI_USAGE.md', 'https://github.com/', true], ['Contact the team', 'mailto:hello@example.com']] },
];

export function Footer() {
  const [email, setEmail] = useState('');
  const join = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) { toast('Enter a valid email'); return; }
    try {
      const res = await fetch(`${getConfig().apiBase}/api/subscribe`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
      toast(res.ok ? "You're on the list" : 'Could not sign you up right now');
    } catch {
      toast('Could not sign you up right now');
    }
    setEmail('');
  };
  return (
    <footer className="site">
      <div className="wrap col" style={{ paddingTop: 72, gap: 56 }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: 32, alignItems: 'flex-end', justifyContent: 'space-between', paddingBottom: 48, borderBottom: '1px solid rgba(255,255,255,.12)' }}>
          <h2 style={{ margin: 0, maxWidth: 560, fontSize: 'clamp(32px,4vw,48px)', lineHeight: 1.05, fontWeight: 800, letterSpacing: '-0.04em' }}>Stop fake receipts <span style={{ color: '#DDF36A' }}>at your stall.</span></h2>
          <form style={{ flex: '0 1 440px', display: 'flex', flexDirection: 'column', gap: 10 }} onSubmit={(e) => { e.preventDefault(); void join(); }}>
            <label htmlFor="fmail" style={{ fontSize: 14, color: '#B7C9BE' }}>Get launch updates. One email when mainnet is live.</label>
            <div style={{ display: 'flex', gap: 8, padding: 6, borderRadius: 18, background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.14)' }}>
              <input id="fmail" type="email" placeholder="you@shop.ng" value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: 1, minWidth: 0, height: 48, border: 0, outline: 0, background: 'transparent', color: '#FFFFFF', fontSize: 15, padding: '0 12px' }} />
              <button type="submit" className="btn btn-lime btn-sm" style={{ height: 48 }}>Notify me</button>
            </div>
          </form>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 40, alignItems: 'flex-start' }}>
          <div className="col" style={{ flex: '2 1 280px', gap: 18 }}>
            <Logo size={28} onDark />
            <p style={{ margin: 0, maxWidth: 320, fontSize: 15, lineHeight: '23px', color: '#B7C9BE' }}>Post-quantum receipts for market sellers and the buyers who trust them.</p>
          </div>
          {COLS.map((c) => (
            <nav key={c.h} aria-label={c.h} className="col" style={{ flex: '1 1 160px', gap: 14 }}>
              <h3 className="fh">{c.h}</h3>
              {c.links.map(([t, u, ext]) => <a key={t} className="fl" href={u} {...(ext ? { target: '_blank', rel: 'noreferrer' } : {})}>{t}</a>)}
            </nav>
          ))}
        </div>
        <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'space-between', padding: '20px 0', borderTop: '1px solid rgba(255,255,255,.12)', fontSize: 13, color: '#B7C9BE' }}>
          <span>© {new Date().getFullYear()} Sealed · MIT licence · Built for the QoreChain Developer Fest</span>
          <span className="pill" style={{ background: 'rgba(221,243,106,.12)', color: '#DDF36A' }}><span className="dot a-ping" />Runs on QoreChain testnet</span>
        </div>
      </div>
      <div className="giant" aria-hidden="true">sealed.</div>
    </footer>
  );
}
