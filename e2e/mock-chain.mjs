// A stand-in QoreChain EVM node for end-to-end tests. It answers the JSON-RPC calls Sealed makes
// (eth_getTransactionReceipt, eth_call, eth_getCode, eth_chainId) and executes the two transactions
// the mock QoreX wallet sends: deploying SealedRegistry and calling seal(bytes32,uint64).
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

const SEL_SEAL = '6c6bc637';
const SEL_REQUIRE_PQC = 'eb71be14';
const TOPIC_SEALED = '0x2755a26eda7373d9b68c04df50fd9c27c651b61bb99dec400dfc65471bdbe93f';
const word = (hex) => hex.replace(/^0x/, '').padStart(64, '0');

export function startMockChain({ registry, port = 0 }) {
  const receipts = new Map();
  const registries = new Set([registry.toLowerCase()]);
  let height = 1_284_500;
  const newHash = (s) => `0x${createHash('sha256').update(`${s}|${Date.now()}|${Math.random()}`).digest('hex')}`;

  function send({ from, to, data }) {
    const hash = newHash(`${from}|${to}|${data}`);
    const base = { transactionHash: hash, blockNumber: `0x${(++height).toString(16)}`, from: from.toLowerCase(), to: to ?? null, contractAddress: null, logs: [] };
    if (!to) {
      const address = `0x${hash.slice(-40)}`;
      registries.add(address);
      receipts.set(hash, { ...base, status: '0x1', contractAddress: address });
    } else if (registries.has(to.toLowerCase()) && data.startsWith(`0x${SEL_SEAL}`)) {
      const fp = data.slice(10, 74);
      const total = data.slice(74, 138);
      receipts.set(hash, {
        ...base, status: '0x1',
        logs: [{ address: to.toLowerCase(), topics: [TOPIC_SEALED, `0x${fp}`, `0x${word(from.toLowerCase())}`], data: `0x${total}${word('1')}` }],
      });
    } else {
      receipts.set(hash, { ...base, status: '0x0' });
    }
    return hash;
  }

  function call(method, params) {
    switch (method) {
      case 'eth_chainId': return '0x2648';
      case 'eth_getTransactionReceipt': return receipts.get(String(params[0]).toLowerCase()) ?? null;
      case 'eth_getCode': return registries.has(String(params[0]).toLowerCase()) ? '0x6080' : '0x';
      case 'eth_call': return String(params[0].data).startsWith(`0x${SEL_REQUIRE_PQC}`) ? `0x${word('1')}` : `0x${word('1')}${word('1')}`;
      default: throw new Error(`mock chain: unsupported ${method}`);
    }
  }

  const server = createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', 'content-type');
    if (req.method === 'OPTIONS') return res.end();
    let body = '';
    for await (const c of req) body += c;
    res.setHeader('content-type', 'application/json');
    const msg = JSON.parse(body || '{}');
    if (req.url === '/mock/send') return res.end(JSON.stringify({ hash: send(msg) }));
    try {
      res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: call(msg.method, msg.params ?? []) }));
    } catch (e) {
      res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: e.message } }));
    }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}`, receipts })));
}

/**
 * Injected into the page: a QoreX EVM provider announced over EIP-6963 (rdns network.qore.qorex),
 * like the real extension. It never sets window.ethereum.
 */
export function qorexMockScript(chainUrl, address) {
  return `
    (() => {
      const calls = [];
      const provider = {
        async request({ method, params }) {
          calls.push({ method, params });
          if (method === 'eth_requestAccounts') return [${JSON.stringify(address)}];
          if (method === 'eth_chainId') return '0x2648';
          if (method === 'eth_sendTransaction') {
            if (window.__qorexReject) { const e = new Error('User rejected'); e.code = 4001; throw e; }
            const r = await fetch(${JSON.stringify(chainUrl)} + '/mock/send', { method: 'POST', body: JSON.stringify(params[0]) }).then((r) => r.json());
            return r.hash;
          }
          const e = new Error('unsupported'); e.code = 4200; throw e;
        },
      };
      window.__qorexCalls = calls;
      const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', {
        detail: Object.freeze({ info: { uuid: 'qorex-test', name: 'QoreX', icon: '', rdns: 'network.qore.qorex' }, provider }),
      }));
      window.addEventListener('eip6963:requestProvider', announce);
      announce();
    })();`;
}
