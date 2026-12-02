import { useState } from 'react';
import { explorerTxUrl, isAddress, rpc, waitForReceipt } from '@sealed/chain';
import { Icon } from '../components/icons.tsx';
import { AppShell, MobileHead } from '../components/shell.tsx';
import { toast } from '../components/toast.tsx';
import { getConfig, reloadConfig } from '../lib/app.ts';
import { saveNetworkOverride } from '../lib/config.ts';
import { href } from '../lib/router.ts';
import { copyText } from '../lib/share.ts';
import { disconnectWallet, getQorex } from '../lib/wallet.ts';

type Phase =
  | { kind: 'idle' }
  | { kind: 'busy'; step: string; txHash?: string }
  | { kind: 'done'; address: string; txHash?: string }
  | { kind: 'error'; message: string; txHash?: string };

/** Point this browser at a registry, keeping any other network override. */
function applyRegistry(address: string): void {
  let current = {};
  try {
    current = JSON.parse(localStorage.getItem('sealed.network.override') ?? '{}');
  } catch { /* corrupt override: replace it */ }
  saveNetworkOverride({ ...current, registry: address });
  reloadConfig();
  disconnectWallet();
}

/**
 * One-time setup: deploy SealedRegistry from the seller's QoreX account.
 * QoreChain only admits EVM transactions from accounts with an ML-DSA-87 key and
 * an open authorisation window, which QoreX opens on approval, so deploying
 * through the wallet is the path that works (a raw-key script would be refused).
 */
export function DeployPage() {
  const cfg = getConfig();
  const [requirePqc, setRequirePqc] = useState(true);
  const [existing, setExisting] = useState('');
  const [phase, setPhase] = useState<Phase>(isAddress(cfg.network.registry) ? { kind: 'done', address: cfg.network.registry } : { kind: 'idle' });

  const deploy = async () => {
    let txHash: string | undefined;
    try {
      setPhase({ kind: 'busy', step: 'Connecting QoreX…' });
      const q = await getQorex(cfg);
      const account = await q.connect();
      setPhase({ kind: 'busy', step: 'Approve the deployment in QoreX…' });
      txHash = await q.deployRegistry(account, requirePqc);
      setPhase({ kind: 'busy', step: 'Waiting for QoreChain to include it…', txHash });
      const r = await waitForReceipt(cfg.network, txHash);
      if (!r) throw new Error('QoreChain has not confirmed the deployment yet. Check the explorer, then paste the contract address below.');
      if (r.status !== '0x1' || !r.contractAddress) throw new Error('QoreChain rejected the deployment.');
      const address = r.contractAddress.toLowerCase();
      applyRegistry(address);
      setPhase({ kind: 'done', address, txHash });
      toast('Contract deployed');
    } catch (e) {
      setPhase({ kind: 'error', message: (e as Error).message, txHash });
    }
  };

  const useExisting = async () => {
    const a = existing.trim().toLowerCase();
    if (!isAddress(a)) { toast('That is not a 0x address'); return; }
    try {
      const code = await rpc<string>(cfg.network.rpc, 'eth_getCode', [a, 'latest']);
      if (!code || code === '0x') { toast('No contract at that address on this network'); return; }
    } catch (e) {
      toast((e as Error).message);
      return;
    }
    applyRegistry(a);
    setPhase({ kind: 'done', address: a });
    toast('Contract saved');
  };

  const snippet = phase.kind === 'done' ? `window.__SEALED__ = {\n  network: { registry: '${phase.address}' },\n};` : '';

  return (
    <AppShell active="settings">
      <MobileHead />
      <h1 className="h1 a-up">Deploy the Sealed contract</h1>
      <div className="col" style={{ gap: 20, maxWidth: 760 }}>
        <section className="card a-up" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p className="muted" style={{ margin: 0, fontSize: 15, lineHeight: '23px' }}>
            Sealed records every receipt in a small contract, <b>SealedRegistry</b>, on QoreChain {cfg.network.chainId} (EVM chain {cfg.network.evmChainId}).
            Deploy it once from your QoreX account, then every seller and buyer uses the same address.
          </p>
          <p className="notice notice-info" style={{ margin: 0 }}>
            <Icon name="info" size={18} color="var(--pq-ink)" />
            Use a QoreX account imported from MetaMask (EVM accounts), on testnet (diana), with an ML-DSA post-quantum key set up and some test QOR for gas.
          </p>
          <label className="row" style={{ gap: 10, fontSize: 15 }}>
            <input type="checkbox" checked={requirePqc} onChange={(e) => setRequirePqc(e.target.checked)} />
            Only sellers with a registered ML-DSA-87 key can seal (recommended on testnet)
          </label>
          <button type="button" className="btn btn-primary btn-lg a-press" onClick={deploy} disabled={phase.kind === 'busy'}>
            <Icon name="wallet" size={18} color="#FFFFFF" />{phase.kind === 'busy' ? phase.step : 'Deploy with QoreX'}
          </button>
          {phase.kind === 'error' && <p className="notice notice-warn" style={{ margin: 0 }}><Icon name="warn" size={18} color="var(--amber-icon)" />{phase.message}</p>}
          {'txHash' in phase && phase.txHash && (
            <a href={explorerTxUrl(cfg.network, phase.txHash)} target="_blank" rel="noreferrer" style={{ fontSize: 14, fontWeight: 700 }}>Deployment transaction ↗</a>
          )}
        </section>

        {phase.kind === 'done' && (
          <section className="card a-up" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Contract ready</h2>
            <span className="mono" style={{ fontSize: 14, wordBreak: 'break-all' }}>{phase.address}</span>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              This browser now uses it. So that buyers' phones use it too, put this in <span className="mono">config.js</span> next to <span className="mono">index.html</span> on your host:
            </p>
            <pre className="mono" style={{ margin: 0, padding: 14, borderRadius: 14, background: 'var(--surface-2)', fontSize: 13, overflowX: 'auto' }}>{snippet}</pre>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-ink btn-sm" onClick={async () => toast((await copyText(snippet)) ? 'Copied' : 'Could not copy')}><Icon name="copy" size={16} />Copy config.js</button>
              <a className="btn btn-primary btn-sm" href={href('/app')}>Start a sale</a>
            </div>
          </section>
        )}

        <section className="card a-up" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Already deployed?</h2>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <input className="input mono grow" style={{ minWidth: 0, flex: '1 1 280px' }} placeholder="0x… contract address" aria-label="Contract address" value={existing} onChange={(e) => setExisting(e.target.value)} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={useExisting}>Use this contract</button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
