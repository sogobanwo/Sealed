import type { ReactNode } from 'react';
import { shortHash } from '@sealed/core';
import { Logo } from './brand.tsx';
import { Icon, Rings, type IconName } from './icons.tsx';
import { href } from '../lib/router.ts';
import { useStore } from '../lib/store.ts';
import { toggleTheme } from '../lib/theme.ts';
import { getConfig } from '../lib/app.ts';

type Tab = 'sale' | 'receipts' | 'verify' | 'settings';

const NAV: { id: Tab; label: string; short: string; path: string; icon: IconName }[] = [
  { id: 'sale', label: 'New sale', short: 'New sale', path: '/app', icon: 'cart' },
  { id: 'receipts', label: 'Receipts', short: 'Receipts', path: '/app/receipts', icon: 'receipts' },
  { id: 'verify', label: 'Verify a receipt', short: 'Verify', path: '/verify', icon: 'shield' },
  { id: 'settings', label: 'Settings', short: 'Settings', path: '/app/settings', icon: 'sliders' },
];

export function ThemeButton({ className = 'icon-btn' }: { className?: string }) {
  return (
    <button type="button" className={className} aria-label="Switch light or dark mode" onClick={toggleTheme}>
      <span className="ic-moon"><Icon name="moon" size={18} /></span>
      <span className="ic-sun"><Icon name="sun" size={18} /></span>
    </button>
  );
}

function WalletCard() {
  const account = useStore((s) => s.account);
  const mode = useStore((s) => s.walletMode);
  const cfg = getConfig();
  return (
    <div className="wallet-card forest">
      <Rings size={140} style={{ right: -50, top: -50 }} />
      <div className="row" style={{ gap: 8, position: 'relative' }}>
        <span className={account ? 'dot a-ping' : 'dot'} style={account ? undefined : { background: '#8C9991' }} />
        <span style={{ fontSize: 13, fontWeight: 600 }}>
          {account ? (account.kind === 'demo' ? 'Demo wallet' : 'QoreX connected') : mode === 'demo' ? 'Demo mode' : 'Wallet not connected'}
        </span>
      </div>
      <span className="mono soft" style={{ fontSize: 13, position: 'relative' }}>
        {account ? shortHash(account.address, 7, 4) : 'Connect when you seal'}
      </span>
      <span className="soft" style={{ fontSize: 12, position: 'relative' }}>
        {cfg.network.chainId}
      </span>
      <a className="btn btn-lime btn-sm a-press" href="https://build.qorechain.io" target="_blank" rel="noreferrer" style={{ position: 'relative', height: 40 }}>
        Get free test QOR
      </a>
    </div>
  );
}

export function AppShell({ active, children, tabbar = true }: { active: Tab; children: ReactNode; tabbar?: boolean }) {
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <a href={href('/')} aria-label="Sealed home" style={{ padding: '0 8px' }}>
          <Logo size={26} />
        </a>
        <div className="col" style={{ gap: 4 }}>
          <span className="label" style={{ padding: '0 14px 8px', fontSize: 11 }}>Shop</span>
          {NAV.map((n) => (
            <a key={n.id} className="nav-link" href={href(n.path)} aria-current={n.id === active ? 'page' : undefined}>
              <Icon name={n.icon} />
              {n.label}
            </a>
          ))}
        </div>
        <div className="col" style={{ gap: 12, marginTop: 'auto' }}>
          <button type="button" className="nav-link" onClick={toggleTheme} style={{ border: 0, background: 'transparent', width: '100%' }}>
            <span className="ic-moon"><Icon name="moon" /></span>
            <span className="ic-sun"><Icon name="sun" /></span>
            <span className="grow" style={{ textAlign: 'left' }}>Dark mode</span>
            <span className="tgl"><span className="tgl-k" /></span>
          </button>
          <WalletCard />
        </div>
      </nav>
      <main className={tabbar ? 'main' : 'main no-tabbar'} id="main">
        {children}
      </main>
      {tabbar && (
        <nav className="tabbar" aria-label="App">
          {NAV.map((n) => (
            <a key={n.id} href={href(n.path)} aria-current={n.id === active ? 'page' : undefined}>
              <span className="ic"><Icon name={n.icon} /></span>
              {n.short}
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}

export function MobileHead({ right }: { right?: ReactNode }) {
  return (
    <header className="mobile-head">
      <a href={href('/')} aria-label="Sealed home" className="grow">
        <Logo size={22} />
      </a>
      {right}
      <ThemeButton />
    </header>
  );
}
