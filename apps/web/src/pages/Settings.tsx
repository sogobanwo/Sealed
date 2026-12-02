import type { ReactNode } from 'react';
import { useState } from 'react';
import { formatNaira, parseNaira, shortHash } from '@sealed/core';
import { TESTNET } from '@sealed/chain';
import { Icon } from '../components/icons.tsx';
import { ProductArt, photoToDataUrl } from '../components/ProductArt.tsx';
import { AppShell, MobileHead } from '../components/shell.tsx';
import { toast } from '../components/toast.tsx';
import { getConfig, reloadConfig } from '../lib/app.ts';
import { clearNetworkOverride, saveNetworkOverride } from '../lib/config.ts';
import { DEFAULT_PRODUCTS, perLabel, setState, useStore, type ProductKind } from '../lib/store.ts';
import { connectWallet, disconnectWallet } from '../lib/wallet.ts';

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="card a-up" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="col" style={{ gap: 4 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{title}</h2>
        {sub && <p className="muted" style={{ margin: 0, fontSize: 14 }}>{sub}</p>}
      </div>
      {children}
    </section>
  );
}

export function SettingsPage() {
  const shop = useStore((s) => s.shop);
  const mode = useStore((s) => s.walletMode);
  const account = useStore((s) => s.account);
  const products = useStore((s) => s.products);
  const theme = useStore((s) => s.theme);
  const cfg = getConfig();
  const [rest, setRest] = useState(cfg.network.rest);
  const [chainId, setChainId] = useState(cfg.network.chainId);
  const [busy, setBusy] = useState(false);
  const [np, setNp] = useState({ name: '', unit: '', per: '', price: '', kind: 'bag' as ProductKind, category: 'Provisions' });

  const connect = async () => {
    setBusy(true);
    try {
      const a = await connectWallet(getConfig());
      toast(`Connected ${shortHash(a.address, 7, 4)}`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell active="settings">
      <MobileHead />
      <h1 className="h1 a-up">Settings</h1>
      <div className="col" style={{ gap: 20, maxWidth: 760 }}>
        <Section title="Your shop" sub="Printed at the top of every receipt.">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            <label className="field"><span className="label">Shop name</span><input className="input" value={shop.name} placeholder="Mama Ngozi Provisions" onChange={(e) => setState({ shop: { ...shop, name: e.target.value } })} /></label>
            <label className="field"><span className="label">Market or area</span><input className="input" value={shop.place} placeholder="Balogun Market, Lagos" onChange={(e) => setState({ shop: { ...shop, place: e.target.value } })} /></label>
          </div>
        </Section>

        <Section title="Wallet" sub="QoreX signs each seal with ECDSA and ML-DSA-87. Demo mode lets you try Sealed without a wallet; demo receipts are clearly labelled and never touch QoreChain.">
          <div className="seg" role="group" aria-label="Wallet mode" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
            <button type="button" aria-pressed={mode === 'qorex'} onClick={() => { setState({ walletMode: 'qorex' }); disconnectWallet(); }}>QoreX wallet</button>
            <button type="button" aria-pressed={mode === 'demo'} onClick={() => { setState({ walletMode: 'demo' }); disconnectWallet(); }}>Demo mode</button>
          </div>
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span className="mono" style={{ fontSize: 14 }}>{account ? account.address : 'Not connected'}</span>
            {account ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={disconnectWallet}>Disconnect</button>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={connect} disabled={busy}><Icon name="wallet" size={16} color="#FFFFFF" />{busy ? 'Connecting…' : mode === 'demo' ? 'Use demo wallet' : 'Connect QoreX'}</button>
            )}
          </div>
          {mode === 'qorex' && <p className="notice notice-info" style={{ margin: 0 }}><Icon name="info" size={18} color="var(--pq-ink)" />In QoreX, switch to testnet (diana): app → Settings → "Use testnet (developers)"; extension → Developer mode → "Switch to testnet (diana)". Get test QOR from the faucet.</p>}
        </Section>

        <Section title="Network" sub="Where receipts are sealed and read back.">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            <label className="field"><span className="label">Chain id</span><input className="input mono" value={chainId} onChange={(e) => setChainId(e.target.value)} /></label>
            <label className="field"><span className="label">REST endpoint</span><input className="input mono" value={rest} onChange={(e) => setRest(e.target.value)} /></label>
          </div>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ink btn-sm" onClick={() => { saveNetworkOverride({ chainId: chainId.trim(), rest: rest.trim() }); reloadConfig(); disconnectWallet(); toast('Network saved'); }}>Save network</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { clearNetworkOverride(); reloadConfig(); setRest(TESTNET.rest); setChainId(TESTNET.chainId); toast('Back to QoreChain testnet'); }}>Reset to testnet</button>
          </div>
          <span className="muted" style={{ fontSize: 13 }}>Reading through the Sealed server: {cfg.useProxy ? 'on' : 'off'} · AI sale reader: {cfg.aiParser ? 'server' : 'on this device'}</span>
        </Section>

        <Section title="Appearance">
          <div className="seg" role="group" aria-label="Theme">
            {(['light', 'dark', 'system'] as const).map((t) => (
              <button key={t} type="button" aria-pressed={theme === t} onClick={() => setState({ theme: t })}>{t === 'system' ? 'Match phone' : t[0].toUpperCase() + t.slice(1)}</button>
            ))}
          </div>
        </Section>

        <Section title="Products" sub="What shows on the New sale screen. Add a photo of your own stock: a clear shot on a plain background looks best.">
          <div className="col" style={{ gap: 10 }}>
            {products.map((p) => (
              <div className="row" key={p.id} style={{ gap: 12 }}>
                <span style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', overflow: 'hidden' }}><ProductArt id={p.id} name={p.name} kind={p.kind} photo={p.photo} size={46} /></span>
                <span className="col grow"><strong style={{ fontSize: 15 }}>{p.name}</strong><span className="muted" style={{ fontSize: 13 }}>{p.unit} · {p.category}</span></span>
                <span className="num" style={{ fontWeight: 800 }}>{formatNaira(p.price)}<span className="muted" style={{ fontWeight: 600, fontSize: 12 }}> / {perLabel(p)}</span></span>
                <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer', height: 40 }}>
                  <Icon name="camera" size={16} />{p.photo ? 'Change' : 'Photo'}
                  <input type="file" accept="image/*" className="sr-only" aria-label={`Photo for ${p.name}`} onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const photo = await photoToDataUrl(f);
                      setState((st) => ({ products: st.products.map((x) => (x.id === p.id ? { ...x, photo } : x)) }));
                      toast('Photo added');
                    } catch { toast('Could not read that photo'); }
                  }} />
                </label>
                {p.photo && <button type="button" className="icon-btn" aria-label={`Remove photo of ${p.name}`} onClick={() => setState((st) => ({ products: st.products.map((x) => (x.id === p.id ? { ...x, photo: undefined } : x)) }))}><Icon name="close" size={14} /></button>}
                <button type="button" className="icon-btn" aria-label={`Remove ${p.name}`} onClick={() => setState({ products: products.filter((x) => x.id !== p.id) })}><Icon name="trash" size={16} /></button>
              </div>
            ))}
          </div>
          <form className="col" style={{ gap: 10, borderTop: '1px solid var(--line)', paddingTop: 16 }} onSubmit={(e) => {
            e.preventDefault();
            const price = parseNaira(np.price);
            if (!np.name.trim() || price === null) return;
            setState({ products: [...products, { id: `p${Date.now()}`, name: np.name.trim(), unit: np.unit.trim() || 'Each', per: np.per.trim() || undefined, price, kind: np.kind, category: np.category.trim() || 'Other' }] });
            setNp({ ...np, name: '', unit: '', per: '', price: '' });
          }}>
            <span className="label">Add a product</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <input className="input" placeholder="Name" aria-label="Product name" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
              <input className="input" placeholder="Unit, e.g. 5 litres" aria-label="Unit" value={np.unit} onChange={(e) => setNp({ ...np, unit: e.target.value })} />
              <input className="input" placeholder="Price, e.g. 8.5k" aria-label="Price" value={np.price} onChange={(e) => setNp({ ...np, price: e.target.value })} />
              <input className="input" placeholder="Price per, e.g. bag" aria-label="Price per" value={np.per} onChange={(e) => setNp({ ...np, per: e.target.value })} />
              <input className="input" placeholder="Category" aria-label="Category" value={np.category} onChange={(e) => setNp({ ...np, category: e.target.value })} />
              <select className="input" aria-label="Icon" value={np.kind} onChange={(e) => setNp({ ...np, kind: e.target.value as ProductKind })}>
                <option value="bag">Bag</option><option value="bottle">Bottle</option><option value="box">Box</option><option value="can">Tin</option>
              </select>
            </div>
            <div className="row" style={{ gap: 10 }}>
              <button type="submit" className="btn btn-soft btn-sm">Add product</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setState({ products: DEFAULT_PRODUCTS })}>Restore sample products</button>
            </div>
          </form>
        </Section>
      </div>
    </AppShell>
  );
}
