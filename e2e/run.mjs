// End-to-end test: real web app + real Sealed server + mock QoreChain node + mock QoreX wallet.
// Covers: seal with QoreX → QR link → buyer verifies (phone) → edited copy caught → demo mode
// across browsers → receipts history with check counts → dark mode → wallet rejection.
// Run after `npm run build`:  npm run test:e2e
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { qorexMockScript, startMockChain } from './mock-chain.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = join(root, 'e2e/artifacts');
mkdirSync(shots, { recursive: true });
const SELLER = 'qor1x9q8w7e6r5t4y3u2i1o0p8k2fz4ndl3n';
const PORT = 8790 + Math.floor(Math.random() * 100);
const BASE = `http://127.0.0.1:${PORT}`;
let failures = 0;
const step = async (name, fn) => {
  const t = Date.now();
  try { await fn(); console.log(`  ✓ ${name} (${Date.now() - t} ms)`); }
  catch (e) { failures++; console.log(`  ✗ ${name}\n    ${e.message.split('\n').slice(0, 6).join('\n    ')}`); }
};
const settle = (p) => p.waitForTimeout(1400); // let entrance animations finish before screenshots
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

const chain = await startMockChain();
const server = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', join(root, 'apps/server/src/server.ts')], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', QORE_REST: chain.url, SEALED_DATA_DIR: mkdtempSync(join(tmpdir(), 'sealed-e2e-')), ANTHROPIC_API_KEY: '' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes('Sealed →') && resolve());
  server.on('exit', (c) => reject(new Error(`server exited ${c}`)));
  setTimeout(() => reject(new Error('server did not start')), 10_000);
});

const browser = await chromium.launch();
const errors = [];
const watch = (page, label) => {
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text()) && errors.push(`${label}: ${m.text()}`));
};

console.log('\nSealed end-to-end\n');
const seller = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await seller.addInitScript(qorexMockScript(chain.url, SELLER));
const page = await seller.newPage();
watch(page, 'seller');
let verifyUrl = '';

await step('landing page renders with photos, sections and footer', async () => {
  await page.goto(BASE);
  await page.getByRole('heading', { name: /Receipts nobody/ }).waitFor();
  expect(await page.locator('img[src="photos/hero.jpg"]').count() === 1, 'hero photo missing');
  expect(await page.getByText('Built before Q-Day.').count() === 1, 'PQ section missing');
  expect(await page.locator('footer.site').count() === 1, 'footer missing');
  await settle(page); await page.screenshot({ path: join(shots, '01-landing.png'), fullPage: true });
});

await step('seller builds a sale from taps and plain words', async () => {
  await page.goto(`${BASE}/#/app`);
  await page.getByPlaceholder('e.g. Mama Ngozi Provisions').fill('Mama Ngozi Provisions');
  await page.getByPlaceholder('e.g. Mama Ngozi Provisions').press('Enter');
  await page.getByRole('button', { name: 'Add Rice, 50kg bag' }).click();
  await page.getByRole('button', { name: 'Add one Rice, 50kg bag' }).first().click();
  await page.locator('#ai').fill('1 groundnut oil 8500, 2 tomato paste');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder('Name (optional)').fill('Ada Okafor');
  const total = await page.locator('aside .big-money').innerText();
  expect(total.includes('99,800'), `expected ₦99,800 total, got ${total}`); // 2×45,000 + 8,500 + 2×650
  await settle(page); await page.screenshot({ path: join(shots, '02-sale.png') });
});

await step('sealing calls QoreX with a MsgSend + SEALED1 memo and lands on the receipt', async () => {
  await page.getByRole('button', { name: /Seal receipt/ }).first().click();
  await page.waitForURL(/#\/r\/SLD-/, { timeout: 30_000 });
  const calls = await page.evaluate(() => window.qorex.native.calls);
  const sign = calls.find((c) => c[0] === 'signAndBroadcast')[1];
  expect(sign.chainId === 'qorechain-diana', 'wrong chain');
  expect(sign.messages[0].typeUrl === '/cosmos.bank.v1beta1.MsgSend', 'wrong message type');
  expect(/^SEALED1 [0-9a-f]{64} 9980000$/.test(sign.memo), `bad memo ${sign.memo}`);
  await page.getByText('Confirmed').waitFor({ timeout: 20_000 });
  await page.getByText('verified ✓').waitFor();
  verifyUrl = await page.locator('svg[data-qr]').first().getAttribute('data-qr');
  expect(verifyUrl.startsWith(`${BASE}/#/v/`), `QR link ${verifyUrl}`);
  await settle(page); await page.screenshot({ path: join(shots, '03-sealed.png'), fullPage: true });
});

const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const buyer = await phone.newPage();
watch(buyer, 'buyer');

await step('buyer on a phone (no wallet) sees Verified', async () => {
  await buyer.goto(verifyUrl);
  await buyer.getByRole('heading', { name: 'Verified receipt' }).waitFor({ timeout: 20_000 });
  expect(await buyer.getByText('₦99,800').count() > 0, 'total missing');
  expect(await buyer.getByText('It is not a bank alert', { exact: false }).count() === 1, 'honest scope line missing');
  await settle(buyer); await buyer.screenshot({ path: join(shots, '04-verified-phone.png'), fullPage: true });
});

await step('an edited copy is caught and shows the sealed amount', async () => {
  const [base, frag] = verifyUrl.split('#/v/');
  const dot = frag.lastIndexOf('.');
  const json = JSON.parse(Buffer.from(frag.slice(0, dot), 'base64url').toString('utf8'));
  json.items[0].p = 49_250_000; // ₦45,000 → ₦492,500 each
  const forged = `${base}#/v/${Buffer.from(JSON.stringify(json)).toString('base64url')}.${frag.slice(dot + 1)}`;
  await buyer.goto(forged);
  await buyer.getByRole('heading', { name: "Don't trust this receipt" }).waitFor({ timeout: 20_000 });
  await buyer.getByText('Seller sealed').waitFor();
  expect(await buyer.getByText('₦99,800').count() > 0, 'sealed amount not shown');
  expect(await buyer.getByText('₦994,800').count() > 0, 'shown amount not shown');
  await settle(buyer); await buyer.screenshot({ path: join(shots, '05-tampered-phone.png'), fullPage: true });
});

await step('a link to a transaction that does not exist is rejected', async () => {
  const [base, frag] = verifyUrl.split('#/v/');
  const fake = `${base}#/v/${frag.slice(0, frag.lastIndexOf('.'))}.${'F'.repeat(64)}`;
  await buyer.goto(fake);
  await buyer.getByText('There is no matching seal on QoreChain', { exact: false }).waitFor({ timeout: 30_000 });
});

await step('garbage links get a clear message', async () => {
  await buyer.goto(`${BASE}/#/v/not-a-receipt.ABCDEF123456`);
  await buyer.getByRole('heading', { name: "This isn't a Sealed receipt" }).waitFor();
});

await step('receipts history lists the sale with buyer-check counts', async () => {
  await page.goto(`${BASE}/#/app/receipts`);
  await page.getByRole('cell', { name: 'Ada Okafor' }).waitFor();
  await page.locator('.pill-bad', { hasText: 'Edited copy caught' }).first().waitFor({ timeout: 10_000 });
  await settle(page); await page.screenshot({ path: join(shots, '06-receipts.png') });
});

await step('QoreX rejection shows a plain message and keeps the draft', async () => {
  await page.goto(`${BASE}/#/app`);
  await page.getByRole('button', { name: 'Add Evaporated milk' }).click();
  await page.evaluate(() => { window.__qorexReject = true; });
  await page.getByRole('button', { name: /Seal receipt/ }).first().click();
  await page.getByText('You cancelled in QoreX. Nothing was sent.').waitFor();
  await page.getByRole('button', { name: 'Back to the receipt' }).click();
  expect(await page.locator('aside').getByText('Evaporated milk').count() === 1, 'draft lost');
  await page.evaluate(() => { window.__qorexReject = false; });
});

await step('demo mode seals without a wallet and verifies from another browser', async () => {
  const demoCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const d = await demoCtx.newPage();
  watch(d, 'demo');
  await d.goto(`${BASE}/#/app/settings`);
  await d.getByRole('button', { name: 'Demo mode' }).click();
  await d.getByPlaceholder('Mama Ngozi Provisions').fill('Demo Stall');
  await d.goto(`${BASE}/#/app`);
  await d.getByRole('button', { name: 'Add Spaghetti' }).click();
  await d.getByRole('button', { name: /Seal receipt/ }).first().click();
  await d.waitForURL(/#\/r\/SLD-/, { timeout: 30_000 });
  await d.getByText('Demo mode: not on QoreChain').waitFor();
  const url = await d.locator('svg[data-qr]').first().getAttribute('data-qr');
  expect(url.includes('.DEMO'), 'demo hash missing');
  const other = await browser.newContext();
  const o = await other.newPage();
  await o.goto(url);
  await o.getByRole('heading', { name: 'Verified receipt' }).waitFor({ timeout: 20_000 });
  await o.getByText('Demo receipt', { exact: false }).waitFor();
  await demoCtx.close();
  await other.close();
});

await step('dark mode applies everywhere and persists', async () => {
  await page.goto(`${BASE}/#/app`);
  await page.getByRole('button', { name: 'Switch light or dark mode' }).first().click();
  expect(await page.evaluate(() => document.documentElement.classList.contains('dk')), 'dk class missing');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg === 'rgb(10, 14, 12)', `dark background expected, got ${bg}`);
  await settle(page); await page.screenshot({ path: join(shots, '07-sale-dark.png') });
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.classList.contains('dk')), 'dark mode not persisted');
  await page.goto(`${BASE}/#/`);
  await settle(page); await page.screenshot({ path: join(shots, '08-landing-dark.png'), fullPage: true });
});

await step('phone layout: tab bar, sticky receipt bar and review sheet', async () => {
  const p = await phone.newPage();
  watch(p, 'phone-seller');
  await p.goto(`${BASE}/#/app`);
  await p.getByPlaceholder('e.g. Mama Ngozi Provisions').count();
  await p.getByRole('button', { name: 'Add Garri, white' }).click();
  await p.locator('.sticky-bar').click();
  await p.getByRole('dialog', { name: 'Review receipt' }).waitFor();
  expect(await p.locator('.tabbar').isVisible(), 'tab bar hidden');
  await settle(p); await p.screenshot({ path: join(shots, '09-phone-review.png') });
  await p.goto(`${BASE}/#/`);
  await settle(p); await p.screenshot({ path: join(shots, '10-phone-landing.png'), fullPage: true });
});

await step('no runtime errors in any page', async () => {
  expect(errors.length === 0, errors.join('\n'));
});

writeFileSync(join(shots, 'verify-url.txt'), verifyUrl);
await browser.close();
server.kill();
chain.server.close();
console.log(`\n${failures ? `${failures} failed` : 'All end-to-end checks passed'}. Screenshots: e2e/artifacts/\n`);
process.exit(failures ? 1 : 0);
