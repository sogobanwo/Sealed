// A stand-in QoreChain node for end-to-end tests. It speaks the one REST route Sealed reads
// (GET /cosmos/tx/v1beta1/txs/{hash}) and accepts broadcasts from the mock QoreX wallet below.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

export function startMockChain(port = 0) {
  const txs = new Map();
  let height = 1_284_500;
  const server = createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', 'content-type');
    if (req.method === 'OPTIONS') return res.end();
    const url = new URL(req.url, 'http://x');
    if (req.method === 'POST' && url.pathname === '/mock/broadcast') {
      let body = '';
      for await (const c of req) body += c;
      const { from, memo, pqc = true } = JSON.parse(body);
      const hash = createHash('sha256').update(`${from}|${memo}|${Date.now()}|${Math.random()}`).digest('hex').toUpperCase();
      txs.set(hash, {
        tx: { body: { memo, messages: [{ '@type': '/cosmos.bank.v1beta1.MsgSend', from_address: from, to_address: from, amount: [{ denom: 'uqor', amount: '1000' }] }] } },
        tx_response: {
          txhash: hash, code: 0, height: String(++height), timestamp: new Date().toISOString(),
          events: [
            { type: 'pqc_hybrid_verify', attributes: [{ key: 'status', value: pqc ? 'verified' : 'failed' }, { key: 'algorithm', value: 'ML-DSA-87' }] },
            { type: 'transfer', attributes: [{ key: 'amount', value: '1000uqor' }] },
          ],
        },
      });
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ txHash: hash, code: 0, height }));
    }
    const m = url.pathname.match(/^\/cosmos\/tx\/v1beta1\/txs\/([0-9A-F]+)$/i);
    res.setHeader('content-type', 'application/json');
    if (m && txs.has(m[1].toUpperCase())) return res.end(JSON.stringify(txs.get(m[1].toUpperCase())));
    res.statusCode = 404;
    res.end(JSON.stringify({ code: 5, message: 'tx not found' }));
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}`, txs })));
}

/** Injected into the page: a QoreX native provider that follows the documented API. */
export function qorexMockScript(chainUrl, address) {
  return `
    window.qorex = { native: {
      capabilities: ['signAndBroadcast', 'signDirectAddsPqcLayer'],
      calls: [],
      async enable(chainId) { this.calls.push(['enable', chainId]); if (chainId !== 'qorechain-diana') { const e = new Error('Unknown chain'); e.code = 4902; throw e; } },
      async getKey(chainId) { return { bech32Address: ${JSON.stringify(address)}, algo: 'secp256k1', name: 'Test seller' }; },
      async signAndBroadcast(req) {
        this.calls.push(['signAndBroadcast', req]);
        if (window.__qorexReject) { const e = new Error('User rejected'); e.code = 4001; throw e; }
        const bytes = Uint8Array.from(atob(req.messages[0].value), c => c.charCodeAt(0));
        const from = new TextDecoder().decode(bytes.slice(2, 2 + bytes[1]));
        const r = await fetch(${JSON.stringify(chainUrl)} + '/mock/broadcast', { method: 'POST', body: JSON.stringify({ from, memo: req.memo }) }).then(r => r.json());
        return { txHash: r.txHash.toLowerCase(), code: 0, height: r.height, shield: 'shielded' };
      },
    } };`;
}
