import { Logo } from './brand.tsx';
import { href } from '../lib/router.ts';

const COLS: { h: string; links: [string, string, boolean?][] }[] = [
  { h: 'Product', links: [['Seller app', href('/app')], ['Verify a receipt', href('/verify')], ['How it works', '#how'], ['Why post-quantum', '#pq']] },
  { h: 'Developers', links: [['GitHub repo', 'https://github.com/sogobanwo/Sealed', true], ['README & docs', 'https://github.com/sogobanwo/Sealed/blob/main/README.md', true], ['QoreChain docs', 'https://docs.qorechain.io', true], ['Get test QOR', 'https://build.qorechain.io', true]] },
  { h: 'Hackathon', links: [['QoreChain Developer Fest', 'https://build.qorechain.io', true], ['Demo video', 'https://youtu.be/x6M-0Dn7VL8', true], ['AI_USAGE.md', 'https://github.com/sogobanwo/Sealed/blob/main/AI_USAGE.md', true], ['Contact the team', 'mailto:sogobanwo@gmail.com']] },
];

export function Footer() {
  return (
    <footer className="site">
      <div className="wrap col" style={{ paddingTop: 72, gap: 56 }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: 32, alignItems: 'flex-end', justifyContent: 'space-between', paddingBottom: 48, borderBottom: '1px solid rgba(255,255,255,.12)' }}>
          <h2 style={{ margin: 0, maxWidth: 560, fontSize: 'clamp(32px,4vw,48px)', lineHeight: 1.05, fontWeight: 800, letterSpacing: '-0.04em' }}>Stop fake receipts <span style={{ color: '#DDF36A' }}>at your stall.</span></h2>
          <a className="btn btn-lime" href={href('/app')}>Seal your first receipt</a>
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
