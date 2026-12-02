/**
 * Sealed server: zero dependencies beyond Node 22.
 *  - serves the built web app (apps/web/dist) and a generated /config.js
 *  - /api/qore/*        read-only proxy to QoreChain REST (so browsers avoid CORS issues)
 *  - /api/demo/txs      demo-mode ledger, so a phone can verify a demo receipt sealed on a laptop
 *  - /api/checks        counts of buyer verifications per transaction (for the Receipts screen)
 *  - /api/parse         "type it like you'd say it": Claude when ANTHROPIC_API_KEY is set, else the built-in parser
 *  - /api/subscribe     launch-updates email list
 * Run: node --experimental-strip-types apps/server/src/server.ts
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSaleText, type CatalogItem, type ChainTx, type DraftItem } from '@sealed/core';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '../../..');

export interface ServerOptions {
  port: number;
  host: string;
  webDir: string;
  dataDir: string;
  rest: string;
  chainId: string;
  explorer: string;
  publicUrl: string;
  anthropicKey?: string;
  anthropicModel: string;
  fetchImpl: typeof fetch;
}

export function optionsFromEnv(env = process.env): ServerOptions {
  return {
    port: Number(env.PORT ?? 8787),
    host: env.HOST ?? '0.0.0.0',
    webDir: env.SEALED_WEB_DIR ?? join(ROOT, 'apps/web/dist'),
    dataDir: env.SEALED_DATA_DIR ?? join(ROOT, 'data'),
    rest: (env.QORE_REST ?? 'https://api-testnet.qore.host').replace(/\/$/, ''),
    chainId: env.QORE_CHAIN_ID ?? 'qorechain-diana',
    explorer: env.QORE_EXPLORER ?? 'https://explore.qore.network',
    publicUrl: env.PUBLIC_URL ?? '',
    anthropicKey: env.ANTHROPIC_API_KEY || undefined,
    anthropicModel: env.SEALED_AI_MODEL ?? 'claude-haiku-5-5',
    fetchImpl: fetch,
  };
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.json': 'application/json',
  '.map': 'application/json', '.ico': 'image/x-icon', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8',
};

/** Tiny JSON file store. Fine for a hackathon deployment; swap for a database later. */
class JsonStore<T> {
  private data: T;
  private readonly file: string;
  private timer: ReturnType<typeof setTimeout> | null = null;
  constructor(file: string, initial: T) {
    this.file = file;
    try {
      this.data = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : initial;
    } catch {
      this.data = initial;
    }
  }
  get(): T { return this.data; }
  update(fn: (d: T) => void): void {
    fn(this.data);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file, JSON.stringify(this.data));
    }, 200);
  }
}

type Checks = Record<string, { verified: number; tampered: number; other: number; last: number }>;

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const isString = typeof body === 'string';
  res.writeHead(status, {
    'content-type': isString ? 'text/plain; charset=utf-8' : 'application/json',
    'cache-control': 'no-store',
    ...headers,
  });
  res.end(isString ? body : JSON.stringify(body));
}

async function readJson(req: IncomingMessage, limit = 32 * 1024): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw new HttpError(413, 'Request too large');
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null');
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Per-IP fixed-window limiter for write endpoints. */
function makeLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; t: number }>();
  return (ip: string) => {
    const now = Date.now();
    const h = hits.get(ip);
    if (!h || now - h.t > windowMs) { hits.set(ip, { n: 1, t: now }); return; }
    if (++h.n > max) throw new HttpError(429, 'Too many requests, slow down');
  };
}

const HASH_RE = /^[0-9A-Fa-f]{16,128}$/;
const DEMO_RE = /^DEMO[0-9A-F]{20,124}$/;

function cleanDraft(items: unknown, catalog: CatalogItem[]): DraftItem[] {
  if (!Array.isArray(items)) return [];
  const out: DraftItem[] = [];
  for (const raw of items.slice(0, 30)) {
    const it = raw as Record<string, unknown>;
    const n = typeof it.n === 'string' ? it.n.trim().slice(0, 80) : '';
    const q = Number.isInteger(it.q) && (it.q as number) > 0 ? Math.min(it.q as number, 9999) : 1;
    const p = Number.isInteger(it.p) && (it.p as number) >= 0 ? (it.p as number) : 0;
    if (!n) continue;
    const cat = typeof it.catalogId === 'string' ? catalog.find((c) => c.id === it.catalogId) : undefined;
    out.push({ n: cat?.name ?? n, q, p: p || cat?.price || 0, catalogId: cat?.id, needsPrice: !(p || cat?.price), source: String(it.source ?? '') });
  }
  return out;
}

async function aiParse(opts: ServerOptions, text: string, catalog: CatalogItem[]): Promise<DraftItem[] | null> {
  if (!opts.anthropicKey) return null;
  const prompt = `You turn a market seller's sale, written in plain words (English or Nigerian Pidgin), into receipt lines.
Catalog (id, name, unit price in kobo): ${JSON.stringify(catalog.slice(0, 80).map((c) => [c.id, c.name, c.price]))}
Rules: quantities are whole numbers; prices are in kobo (₦1 = 100 kobo; "45k" = 4500000 kobo); "each"/"per" means unit price; "for"/"total" means the price is for the whole line, so divide by quantity; if the seller gives no price use the catalog price; match catalog items when they clearly refer to one and set catalogId; never invent items.
Reply with JSON only: {"items":[{"n":name,"q":qty,"p":unitPriceKobo,"catalogId":id or null,"source":words}]}
Sale: ${JSON.stringify(text)}`;
  try {
    const res = await opts.fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': opts.anthropicKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: opts.anthropicModel, max_tokens: 800, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { content?: { type: string; text?: string }[] };
    const textOut = body.content?.find((c) => c.type === 'text')?.text ?? '';
    const json = textOut.slice(textOut.indexOf('{'), textOut.lastIndexOf('}') + 1);
    const items = cleanDraft((JSON.parse(json) as { items?: unknown }).items, catalog);
    return items.length ? items : null;
  } catch {
    return null;
  }
}

export function createSealedServer(opts: ServerOptions) {
  const ledger = new JsonStore<Record<string, ChainTx>>(join(opts.dataDir, 'demo-ledger.json'), {});
  const checks = new JsonStore<Checks>(join(opts.dataDir, 'checks.json'), {});
  const subscribers = new JsonStore<{ email: string; at: number }[]>(join(opts.dataDir, 'subscribers.json'), []);
  const writeLimit = makeLimiter(120, 60_000);
  const aiLimit = makeLimiter(30, 60_000);

  const configJs = () =>
    `window.__SEALED__ = ${JSON.stringify({
      network: { chainId: opts.chainId, rest: opts.rest, explorer: opts.explorer },
      publicUrl: opts.publicUrl,
      useProxy: true,
      apiBase: '',
      aiParser: !!opts.anthropicKey,
    })};\n`;

  async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const ip = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0].trim() || req.socket.remoteAddress || '?';
    const p = url.pathname;

    if (p === '/api/health') return send(res, 200, { ok: true, aiParser: !!opts.anthropicKey, proxy: true, chainId: opts.chainId });

    if (p.startsWith('/api/qore/')) {
      if (req.method !== 'GET') throw new HttpError(405, 'Read only');
      const sub = p.slice('/api/qore'.length);
      if (!/^\/cosmos\/(tx\/v1beta1\/txs\/[0-9A-Fa-f]{16,128}|base\/tendermint\/v1beta1\/(node_info|blocks\/latest))$/.test(sub)) {
        throw new HttpError(404, 'Not proxied');
      }
      let upstream: Response;
      try {
        upstream = await opts.fetchImpl(`${opts.rest}${sub}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
      } catch {
        throw new HttpError(502, 'QoreChain REST is unreachable');
      }
      const text = await upstream.text();
      res.writeHead(upstream.status, { 'content-type': 'application/json', 'cache-control': upstream.ok ? 'public, max-age=30' : 'no-store' });
      res.end(text);
      return;
    }

    if (p === '/api/demo/txs' && req.method === 'POST') {
      writeLimit(ip);
      const tx = (await readJson(req)) as ChainTx;
      if (!tx || typeof tx.hash !== 'string' || !DEMO_RE.test(tx.hash) || typeof tx.memo !== 'string' || tx.memo.length > 256 || typeof tx.signer !== 'string') {
        throw new HttpError(400, 'Not a demo transaction');
      }
      const clean: ChainTx = { hash: tx.hash, code: 0, height: Number(tx.height) || undefined, memo: tx.memo, signer: tx.signer.slice(0, 90), pqc: 'verified', time: new Date().toISOString(), source: 'demo' };
      ledger.update((d) => { d[clean.hash] = clean; });
      return send(res, 201, { ok: true });
    }
    const demoMatch = p.match(/^\/api\/demo\/txs\/([0-9A-Za-z]+)$/);
    if (demoMatch && req.method === 'GET') {
      const tx = ledger.get()[demoMatch[1].toUpperCase()];
      return tx ? send(res, 200, tx) : send(res, 404, { error: 'not found' });
    }

    if (p === '/api/checks' && req.method === 'POST') {
      writeLimit(ip);
      const body = (await readJson(req)) as { txHash?: string; status?: string };
      if (!body?.txHash || !(HASH_RE.test(body.txHash) || DEMO_RE.test(body.txHash.toUpperCase()))) throw new HttpError(400, 'Bad tx hash');
      const key = body.txHash.toUpperCase();
      checks.update((d) => {
        const c = (d[key] ??= { verified: 0, tampered: 0, other: 0, last: 0 });
        if (body.status === 'verified') c.verified++;
        else if (body.status === 'tampered') c.tampered++;
        else c.other++;
        c.last = Date.now();
      });
      return send(res, 201, { ok: true });
    }
    if (p === '/api/checks' && req.method === 'GET') {
      const want = (url.searchParams.get('tx') ?? '').split(',').filter(Boolean).slice(0, 500).map((h) => h.toUpperCase());
      const all = checks.get();
      const out: Checks = {};
      for (const h of want) if (all[h]) out[h] = all[h];
      return send(res, 200, out);
    }

    if (p === '/api/parse' && req.method === 'POST') {
      aiLimit(ip);
      const body = (await readJson(req)) as { text?: string; catalog?: CatalogItem[] };
      const text = String(body?.text ?? '').slice(0, 500);
      const catalog = Array.isArray(body?.catalog)
        ? body.catalog.slice(0, 200).filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string' && Number.isInteger(c.price))
        : [];
      if (!text.trim()) return send(res, 200, { items: [], engine: 'none' });
      const ai = await aiParse(opts, text, catalog);
      return send(res, 200, ai ? { items: ai, engine: 'claude' } : { items: parseSaleText(text, catalog), engine: 'rules' });
    }

    if (p === '/api/subscribe' && req.method === 'POST') {
      writeLimit(ip);
      const body = (await readJson(req)) as { email?: string };
      const email = String(body?.email ?? '').trim().toLowerCase();
      if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(email)) throw new HttpError(400, 'Invalid email');
      subscribers.update((d) => { if (!d.some((s) => s.email === email)) d.push({ email, at: Date.now() }); });
      return send(res, 201, { ok: true });
    }

    throw new HttpError(404, 'Unknown API route');
  }

  async function staticFile(res: ServerResponse, url: URL, method: string): Promise<void> {
    if (url.pathname === '/config.js') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      res.end(configJs());
      return;
    }
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    let file = resolve(opts.webDir, rel || 'index.html');
    if (!file.startsWith(resolve(opts.webDir))) throw new HttpError(403, 'Forbidden');
    let st = await stat(file).catch(() => null);
    if (!st || st.isDirectory()) {
      file = join(opts.webDir, 'index.html');
      st = await stat(file).catch(() => null);
      if (!st) throw new HttpError(503, 'Web app not built yet. Run: npm run build');
    }
    const ext = extname(file);
    res.writeHead(200, {
      'content-type': MIME[ext] ?? 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    if (method === 'HEAD') { res.end(); return; }
    res.end(await readFile(file));
  }

  return createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('permissions-policy', 'camera=(self)');
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else if (req.method === 'GET' || req.method === 'HEAD') await staticFile(res, url, req.method);
      else throw new HttpError(405, 'Method not allowed');
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      if (!res.headersSent) send(res, status, { error: e instanceof Error ? e.message : 'error' });
      else res.end();
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = optionsFromEnv();
  createSealedServer(opts).listen(opts.port, opts.host, () => {
    console.log(`\n  Sealed → http://localhost:${opts.port}`);
    console.log(`  QoreChain REST: ${opts.rest} (${opts.chainId})`);
    console.log(`  AI sale reader: ${opts.anthropicKey ? `Claude (${opts.anthropicModel})` : 'built-in rules (set ANTHROPIC_API_KEY to use Claude)'}\n`);
  });
}
