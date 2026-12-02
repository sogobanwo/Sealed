import { useMemo, useState } from 'react';
import { formatNaira, parseNaira, parseSaleText, type DraftItem, type PaidBy } from '@sealed/core';
import { WalletError } from '@sealed/chain';
import { Icon, Diamond, Rings, Spinner, tileBg } from '../components/icons.tsx';
import { ProductArt } from '../components/ProductArt.tsx';
import { AppShell, MobileHead, ThemeButton } from '../components/shell.tsx';
import { toast } from '../components/toast.tsx';
import { getConfig } from '../lib/app.ts';
import { navigate } from '../lib/router.ts';
import { draftProblems, sealDraft, type SealProgress } from '../lib/seal.ts';
import { addLines, addProduct, perLabel, setLineQty, setState, useStore, type Product } from '../lib/store.ts';

const PAID: { id: PaidBy; label: string }[] = [
  { id: 'transfer', label: 'Transfer' },
  { id: 'cash', label: 'Cash' },
  { id: 'pos', label: 'POS' },
];

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

async function parseWithServer(text: string, products: Product[]): Promise<DraftItem[]> {
  const cfg = getConfig();
  if (cfg.aiParser) {
    try {
      const res = await fetch(`${cfg.apiBase}/api/parse`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, catalog: products.map(({ id, name, price }) => ({ id, name, price })) }),
      });
      if (res.ok) {
        const body = (await res.json()) as { items: DraftItem[] };
        if (Array.isArray(body.items) && body.items.length) return body.items;
      }
    } catch {
      /* fall back to the on-device parser */
    }
  }
  return parseSaleText(text, products);
}

function AiBar() {
  const products = useStore((s) => s.products);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!text.trim()) return;
    setBusy(true);
    const items = await parseWithServer(text, products);
    setBusy(false);
    if (!items.length) {
      toast('Could not find items in that. Try "2 bags rice 45k each".');
      return;
    }
    addLines(items.map((i) => ({ n: i.n, q: i.q, p: i.p, productId: i.catalogId })));
    setText('');
    const missing = items.filter((i) => i.needsPrice).map((i) => i.n);
    toast(missing.length ? `Added. Set a price for ${missing.join(', ')}.` : `Added ${items.length} item${items.length > 1 ? 's' : ''}. Check them before sealing.`);
  };
  return (
    <form className="card ai-bar a-up d1" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Icon name="sparkle" size={22} color="#6D5BF0" />
      <label htmlFor="ai" className="sr-only">Describe the sale in plain words</label>
      <input id="ai" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type it like you'd say it: 2 bags rice 45k each, 1 groundnut oil 8500" autoComplete="off" />
      <span className="pill pill-pq hide-sm">AI draft</span>
      <button type="submit" className="btn btn-pq btn-sm a-press" disabled={busy || !text.trim()}>
        {busy ? 'Reading…' : 'Add'}
      </button>
    </form>
  );
}

function ProductCard({ p, qty }: { p: Product; qty: number }) {
  return (
    <article className={`pcard a-up d2${qty ? ' in' : ''}`}>
      <div className="pcard-img">
        <ProductArt id={p.id} name={p.name} kind={p.kind} photo={p.photo} size={132} />
      </div>
      <h3 className="pcard-name">{p.name}</h3>
      <span className="pcard-sub">{p.unit}</span>
      <span className="pcard-price"><b className="num">{formatNaira(p.price)}</b><small>/ per {perLabel(p)}</small></span>
      {qty ? (
        <span className="pill-stepper" role="group" aria-label={`${p.name} quantity`}>
          <button type="button" aria-label={`Remove one ${p.name}`} onClick={() => addProduct(p, -1)}>−</button>
          <span aria-live="polite">{qty}<span className="hide-sm"> in receipt</span></span>
          <button type="button" aria-label={`Add one ${p.name}`} onClick={() => addProduct(p, 1)}>+</button>
        </span>
      ) : (
        <button type="button" className="pill-add a-press" aria-label={`Add ${p.name}`} onClick={() => addProduct(p, 1)}>
          <Icon name="plus" size={18} width={2.2} />
          <span>Add<span className="hide-sm"> to receipt</span></span>
        </button>
      )}
    </article>
  );
}

function CustomItem() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  if (!open)
    return (
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
        <Icon name="plus" size={16} /> Item not in the list
      </button>
    );
  const kobo = parseNaira(price);
  return (
    <form
      className="col"
      style={{ gap: 8 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || kobo === null) return;
        addLines([{ n: name.trim(), q: 1, p: kobo }]);
        setName('');
        setPrice('');
        setOpen(false);
      }}
    >
      <div className="row" style={{ gap: 8 }}>
        <input className="input grow" aria-label="Item name" placeholder="Item name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        <input className="input" aria-label="Price in naira" placeholder="₦ price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} style={{ width: 120 }} />
      </div>
      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="btn btn-soft btn-sm grow" disabled={!name.trim() || kobo === null}>Add item</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

function ReceiptPanel({ onSeal, className }: { onSeal: () => void; className: string }) {
  const draft = useStore((s) => s.draft);
  const shop = useStore((s) => s.shop);
  const seq = useStore((s) => s.seq);
  const products = useStore((s) => s.products);
  const cfg = getConfig();
  const total = draft.lines.reduce((t, l) => t + l.q * l.p, 0);
  const problems = draftProblems();
  return (
    <aside className={`card receipt-panel ${className}`} aria-label="Current receipt">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Current receipt</h2>
        <span className="mono muted" style={{ fontSize: 12 }}>SLD-{String(seq).padStart(4, '0')} · draft</span>
      </div>
      {!shop.name.trim() && (
        <label className="field">
          <span className="label">Your shop name</span>
          <input className="input" placeholder="e.g. Mama Ngozi Provisions" defaultValue="" onBlur={(e) => setState({ shop: { ...shop, name: e.target.value } })} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        </label>
      )}
      <label className="field">
        <span className="label">Buyer</span>
        <input className="input" placeholder="Name (optional)" value={draft.buyer} onChange={(e) => setState({ draft: { ...draft, buyer: e.target.value } })} />
      </label>
      {draft.lines.length === 0 ? (
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Tap products to add them, or type the sale above.</p>
      ) : (
        <div className="col" style={{ gap: 12 }}>
          {draft.lines.map((l, i) => {
            const prod = products.find((p) => p.id === l.productId);
            return (
              <div className="line" key={`${l.n}-${i}`}>
                <span className="mini" style={{ background: prod ? 'var(--surface-2)' : tileBg(l.productId, l.n) }}>
                  {prod ? <ProductArt id={prod.id} name={prod.name} kind={prod.kind} photo={prod.photo} size={42} /> : <Icon name="receipts" size={18} />}
                </span>
                <div className="grow col" style={{ gap: 2 }}>
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{l.n}</span>
                  {l.p > 0 ? (
                    <span className="num muted" style={{ fontSize: 13 }}>{formatNaira(l.p)} each</span>
                  ) : (
                    <input className="input" style={{ height: 34, fontSize: 13 }} aria-label={`Price for ${l.n}`} placeholder="Set price ₦" onBlur={(e) => {
                      const k = parseNaira(e.target.value);
                      if (k !== null) setState((s) => ({ draft: { ...s.draft, lines: s.draft.lines.map((x, j) => (j === i ? { ...x, p: k } : x)) } }));
                    }} />
                  )}
                </div>
                <span className="stepper">
                  <button type="button" aria-label={`Remove one ${l.n}`} onClick={() => setLineQty(i, l.q - 1)}>−</button>
                  <span>{l.q}</span>
                  <button type="button" aria-label={`Add one ${l.n}`} onClick={() => setLineQty(i, l.q + 1)}>+</button>
                </span>
              </div>
            );
          })}
        </div>
      )}
      <CustomItem />
      <div className="col" style={{ gap: 8 }}>
        <span className="label">Paid by</span>
        <div className="seg" role="group" aria-label="Paid by">
          {PAID.map((p) => (
            <button key={p.id} type="button" aria-pressed={draft.paidBy === p.id} onClick={() => setState({ draft: { ...draft, paidBy: p.id } })}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="totals">
        <div className="row" style={{ justifyContent: 'space-between' }}><span className="muted">Subtotal</span><span className="num" style={{ fontWeight: 600 }}>{formatNaira(total)}</span></div>
        <div className="row" style={{ justifyContent: 'space-between' }}><span className="muted">Sealing fee</span><span className="mono" style={{ fontSize: 13 }}>{Number(cfg.network.sealAmount) / 1e6} test QOR + gas</span></div>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 6 }}><span style={{ fontSize: 16, fontWeight: 700 }}>Total</span><span className="big-money" style={{ fontSize: 32 }}>{formatNaira(total)}</span></div>
      </div>
      <p className="notice notice-warn" style={{ margin: 0 }}>
        <Icon name="warn" size={18} color="var(--amber-icon)" />
        Check the money is in your bank app before you seal.
      </p>
      <button type="button" className="btn btn-primary btn-lg btn-block a-press a-shine" onClick={onSeal} disabled={problems.length > 0} title={problems[0]}>
        <Icon name="lock" size={20} color="#FFFFFF" width={2} />
        Seal receipt{total ? ` · ${formatNaira(total)}` : ''}
      </button>
      <span className="muted" style={{ textAlign: 'center', fontSize: 12 }}>{problems[0] ?? 'QoreX signs with ECDSA + ML-DSA-87'}</span>
    </aside>
  );
}

const STEPS: { id: Exclude<SealProgress['step'], 'done'>; label: string }[] = [
  { id: 'connect', label: 'Connect wallet' },
  { id: 'approve', label: 'Approve in QoreX' },
  { id: 'broadcast', label: 'Broadcasting to QoreChain' },
  { id: 'confirm', label: 'Confirmed on testnet' },
];

function SealingModal({ progress, error, onClose, demo }: { progress: SealProgress; error: string | null; onClose: () => void; demo: boolean }) {
  const order = ['connect', 'approve', 'broadcast', 'confirm', 'done'];
  const at = order.indexOf(progress.step);
  const dots = useMemo(() => Array.from({ length: 81 }, (_, i) => (Math.hypot((i % 9) - 4, Math.floor(i / 9) - 4) * 0.16).toFixed(2)), []);
  return (
    <div className="scrim a-fade" role="presentation">
      <section className="modal a-up d1" role="dialog" aria-modal="true" aria-labelledby="seal-title">
        <div className="forest" style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Rings size={420} style={{ left: '50%', top: '50%', transform: 'translate(-50%,-50%)' }} />
          <div className="lattice" aria-hidden="true">
            {dots.map((d, i) => <span key={i} style={{ animationDelay: `${d}s` }} />)}
          </div>
        </div>
        <div className="col" style={{ padding: 28, gap: 20 }}>
          <div className="col" style={{ gap: 6 }}>
            <h2 id="seal-title" style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em' }}>
              {error ? 'Not sealed' : 'Sealing your receipt…'}
            </h2>
            <p className="ink2" style={{ margin: 0, fontSize: 15 }}>
              {error ?? (demo ? 'Demo mode: nothing is sent to QoreChain.' : 'Two signatures, one classical and one post-quantum. Approve the request in QoreX.')}
            </p>
          </div>
          <ol className="steps" aria-live="polite">
            {STEPS.map((s, i) => {
              const state = error && i === at ? 'error' : i < at ? 'done' : i === at ? 'active' : 'todo';
              return (
                <li key={s.id} className={state}>
                  {state === 'done' && <span className="a-pop" style={{ width: 22, height: 22, borderRadius: 11, background: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={14} color="#FFFFFF" width={3} /></span>}
                  {state === 'active' && <Spinner />}
                  {state === 'todo' && <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="9" style={{ stroke: 'var(--line-4)' }} strokeWidth="2" strokeDasharray="3 3" /></svg>}
                  {state === 'error' && <Icon name="x" size={22} color="var(--red-ink-2)" />}
                  <span className="grow">{s.label}</span>
                </li>
              );
            })}
          </ol>
          <div className="sigs">
            <div className="sig"><span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>ECDSA · classical</span><span className="mono" style={{ fontSize: 16, fontWeight: 600, color: 'var(--primary-ink)' }}>64 bytes</span></div>
            <div className="sig pq"><span style={{ fontSize: 12, fontWeight: 700, color: 'var(--pq-ink)' }}>ML-DSA-87 · post-quantum</span><span className="mono" style={{ fontSize: 16, fontWeight: 600 }}>4,627 bytes</span></div>
          </div>
          {error && (
            <button type="button" className="btn btn-ink btn-block" onClick={onClose}>Back to the receipt</button>
          )}
        </div>
      </section>
    </div>
  );
}

export function SalePage() {
  const products = useStore((s) => s.products);
  const lines = useStore((s) => s.draft.lines);
  const shop = useStore((s) => s.shop);
  const mode = useStore((s) => s.walletMode);
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [sheet, setSheet] = useState(false);
  const [progress, setProgress] = useState<SealProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cats = ['All', ...Array.from(new Set(products.map((p) => p.category)))];
  const shown = products.filter((p) => (category === 'All' || p.category === category) && p.name.toLowerCase().includes(query.toLowerCase()));
  const qtyOf = (id: string) => lines.find((l) => l.productId === id)?.q ?? 0;
  const total = lines.reduce((t, l) => t + l.q * l.p, 0);
  const count = lines.reduce((t, l) => t + l.q, 0);

  const seal = async () => {
    setSheet(false);
    setError(null);
    setProgress({ step: 'connect' });
    try {
      const saved = await sealDraft(setProgress);
      toast('Receipt sealed');
      setProgress(null);
      navigate(`/r/${saved.receipt.id}`);
    } catch (e) {
      setError(e instanceof WalletError || e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  return (
    <AppShell active="sale">
      <MobileHead right={<span className="pill pill-warn">{mode === 'demo' ? 'Demo' : 'Testnet'}</span>} />
      <header className="topbar">
        <div className="col grow" style={{ gap: 2, minWidth: 220 }}>
          <h1 className="h1 a-up">{greeting()}{shop.name ? `, ${shop.name.split(' ')[0] === 'Mama' ? shop.name.split(' ').slice(0, 2).join(' ') : shop.name}` : ''}</h1>
          <span className="muted" style={{ fontSize: 14 }}>{new Date().toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' })}{shop.place ? ` · ${shop.place}` : ''}</span>
        </div>
        <label className="search hide-sm" style={{ width: 320, maxWidth: '100%' }}>
          <Icon name="search" size={18} color="var(--muted)" />
          <input aria-label="Search products" placeholder="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <span className="pill pill-warn hide-sm"><span className="dot a-ping" style={{ background: '#D97706', width: 7, height: 7 }} />{mode === 'demo' ? 'Demo mode' : 'Testnet'}</span>
        <span className="hide-sm"><ThemeButton /></span>
      </header>

      <div className="sale">
        <section className="sale-left">
          <div className="banner forest a-up">
            <Rings size={320} style={{ right: -60, top: -110 }} />
            <div className="col" style={{ gap: 10, flex: 1, position: 'relative' }}>
              <span className="pill pill-lime" style={{ alignSelf: 'flex-start' }}><Diamond color="#0F2A1D" />POST-QUANTUM SEALED</span>
              <h2 style={{ margin: 0, fontSize: 30, lineHeight: '36px', fontWeight: 800, letterSpacing: '-0.03em' }}>Receipts nobody can fake.</h2>
              <p className="soft" style={{ margin: 0, maxWidth: 460, fontSize: 15 }}>Each sale you seal is signed with ML-DSA-87 + ECDSA on QoreChain. Buyers check it with any phone camera.</p>
            </div>
          </div>
          <AiBar />
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 className="a-up" style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.03em' }}>Today's stock</h2>
            <a href="#/app/settings" style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink-2)' }}>Edit products</a>
          </div>
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div className="chips" role="group" aria-label="Category">
              {cats.map((c) => (
                <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{c === 'All' ? 'All items' : c}</button>
              ))}
            </div>
            <span className="muted hide-sm" style={{ fontSize: 14 }}>{shown.length} products</span>
          </div>
          <div className="grid-products">
            {shown.map((p) => <ProductCard key={p.id} p={p} qty={qtyOf(p.id)} />)}
          </div>
          {shown.length === 0 && <p className="muted">No products match. Add one under Settings.</p>}
        </section>
        <ReceiptPanel className="desktop a-up d3" onSeal={seal} />
      </div>

      {lines.length > 0 && !sheet && (
        <button type="button" className="sticky-bar a-sheet" onClick={() => setSheet(true)}>
          <span style={{ width: 30, height: 30, borderRadius: 10, background: '#DDF36A', color: '#0F2A1D', fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{count}</span>
          <span className="col grow"><span style={{ fontSize: 12, color: '#B7C9BE' }}>Current receipt</span><span className="num" style={{ fontSize: 17, fontWeight: 800 }}>{formatNaira(total)}</span></span>
          <span className="btn btn-primary btn-sm" style={{ boxShadow: 'none' }}>Review &amp; seal</span>
        </button>
      )}
      {sheet && (
        <div className="scrim a-fade" onClick={(e) => { if (e.target === e.currentTarget) setSheet(false); }}>
          <div className="sheet a-sheet" role="dialog" aria-modal="true" aria-label="Review receipt" style={{ padding: 0 }}>
            <div className="row" style={{ justifyContent: 'center', paddingTop: 10 }}><span className="handle" style={{ width: 40, height: 5, borderRadius: 999, background: 'var(--line-3)' }} /></div>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => setSheet(false)} style={{ position: 'absolute', right: 16, top: 16, zIndex: 2 }}><Icon name="close" size={16} /></button>
            <ReceiptPanel className="" onSeal={seal} />
          </div>
        </div>
      )}
      {progress && <SealingModal progress={progress} error={error} demo={mode === 'demo'} onClose={() => { setProgress(null); setError(null); }} />}
    </AppShell>
  );
}
