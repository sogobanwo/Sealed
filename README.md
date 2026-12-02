# sealed.

**Receipts nobody can fake.** Sealed lets a market seller seal every sale on QoreChain with a hybrid
**ECDSA + ML-DSA-87** (post-quantum) signature. The buyer scans the QR with any phone camera, with no app and no
wallet, and sees at once whether the receipt is real or exactly what was changed.

Built for the **QoreChain Developer Fest, Quantum Pass** category.

> A sealed receipt proves *the seller issued this exact receipt and nobody changed it*. It is **not** a bank
> alert: sellers confirm the money in their bank app before sealing. The app says this on every verified screen.

---

## How it works

```
Seller (QoreX)                              QoreChain testnet (qorechain-diana)              Buyer (any phone)
──────────────                              ───────────────────────────────────              ─────────────────
1. Build receipt  ─► canonical JSON ─► SHA-256 fingerprint
2. QoreX signAndBroadcast: MsgSend to self (1000 uqor)
   memo = "SEALED1 <fingerprint> <total kobo>"  ─────►  tx signed twice:
                                                        secp256k1 + ML-DSA-87  ─► pqc_hybrid_verify = verified
3. QR = https://<app>/#/v/<receipt base64url>.<txHash>  ─────────────────────────────────►  4. scan
                                                        GET /cosmos/tx/v1beta1/txs/<hash> ◄── 5. read tx
                                                                                            6. recompute fingerprint,
                                                                                               compare memo, signer,
                                                                                               pqc status → ✅ / ❌
```

* **Privacy:** only the fingerprint and the total go on chain. Items and names travel in the URL *fragment*
  (`#…`), which browsers never send to any server.
* **Tamper detection:** change one digit and the fingerprint no longer matches the memo. Because the sealed total
  is in the memo, the buyer is shown *"Shown on this copy ₦994,800 · Seller sealed ₦99,800"*.
* **Post-quantum:** QoreX signs every native transfer with a classical key **and** ML-DSA-87 (FIPS 204).
  Verification requires the chain's `pqc_hybrid_verify` event to report `verified`.
* **Why not put the signature in the QR?** An ML-DSA-87 signature is 4,627 bytes; a QR code tops out at 2,331
  bytes at error-correction level M. The chain holds the proof; the QR holds a ~500-character link.

## Monorepo

| Path | What it is |
|---|---|
| `packages/core` | Receipt model, canonical JSON + SHA-256 fingerprint, memo format, share-link codec, verifier, "type it like you'd say it" sale parser. Zero dependencies. |
| `packages/chain` | QoreX adapter (`window.qorex.native`: `enable`, `getKey`, `signAndBroadcast`), hand-written `MsgSend` protobuf encoder, Cosmos REST reader, demo-mode ledger. |
| `packages/qr` | QR code generator (byte mode, v1–40), so the app needs no QR library. Checked against OpenCV's decoders. |
| `apps/web` | React 19 app bundled with esbuild: landing page, seller checkout, sealing flow, sealed receipt + QR, receipt history, buyer verify page, scanner, settings, dark mode, motion. |
| `apps/server` | Zero-dependency Node server: serves the app, `/config.js`, a read-only QoreChain REST proxy, the demo ledger, buyer-check counts, the AI sale parser, launch sign-ups. |
| `e2e` | Playwright end-to-end test with a mock QoreChain node and a mock QoreX wallet. |

## Run it

Requires **Node 22.6+** (the server and tests run TypeScript directly with `--experimental-strip-types`).

```bash
npm install
npm run build          # bundle the web app into apps/web/dist
npm start              # http://localhost:8787
```

Development, with rebuild on save and server restart:

```bash
npm run dev
```

### Seal a real receipt on QoreChain testnet

1. Install **QoreX** (browser extension, or open the app inside the QoreX mobile app's browser).
2. Switch QoreX to testnet: *app → Settings → "Use testnet (developers)"*, or *extension → Developer mode → "Switch to testnet (diana)"*.
3. Get free test QOR from the faucet linked at [build.qorechain.io](https://build.qorechain.io).
4. Open the app → **New sale** → add items → **Seal receipt** → approve in QoreX.
5. Scan the QR with a phone. For phones to reach your laptop, set `PUBLIC_URL` to an address they can open
   (deploy, or use a tunnel such as `ngrok http 8787` and set `PUBLIC_URL` to the https URL).

No wallet yet? **Settings → Wallet → Demo mode** seals into Sealed's own demo ledger instead of the chain. Demo
receipts carry `DEMO` transaction ids and are labelled "Demo" on every screen.

### Configuration

Environment variables for `npm start` (see `.env.example`):

| Variable | Default | |
|---|---|---|
| `PORT` | `8787` | |
| `PUBLIC_URL` | this page's address | Base URL written into QR links |
| `QORE_CHAIN_ID` | `qorechain-diana` | `qorechain-vladi` for mainnet |
| `QORE_REST` | `https://api-testnet.qore.host` | Cosmos REST endpoint used to read seals back |
| `QORE_EXPLORER` | `https://explore.qore.network` | "View on explorer" links |
| `ANTHROPIC_API_KEY` | empty | Enables Claude for the sale parser; without it the built-in parser runs |
| `SEALED_AI_MODEL` | `claude-haiku-5-5` | |

The seller can also change the chain id and REST endpoint in **Settings → Network**.
Static hosting works too: deploy `apps/web/dist` and edit `dist/config.js` (no proxy, demo ledger stays per-browser).

## Tests

```bash
npm test               # 28 unit tests: core, chain, QR, server
npm run test:e2e       # full browser flow (first time: npx playwright install chromium)
npm run test:qr        # decode every QR version 1–30 with OpenCV (pip install opencv-contrib-python numpy)
npm run typecheck
npm run check          # all of the above except test:qr
```

The end-to-end test seals a receipt through a mock QoreX wallet. It checks the `MsgSend` bytes and the `SEALED1`
memo, opens the QR link on a phone-sized browser and expects **Verified**. It then forges a higher amount and
expects **Don't trust** with both totals shown, and also covers unknown transactions, broken links, wallet
rejection, demo mode across two browsers, receipt history with check counts, dark mode and the phone layout.
Screenshots land in `e2e/artifacts/`.

## Fest submission checklist

- [x] Built with the QoreX wallet and QoreChain testnet; every seal is one hybrid-signed transaction
- [x] Public repo, MIT licence, README, AI_USAGE.md
- [ ] Record the ≤3-minute video: seal → scan → green; edit the amount → red
- [ ] List the testnet address(es) used and one sealed tx hash here
- [ ] Update the GitHub links in `apps/web/src/components/Footer.tsx`

Note: QoreChain's own scaffold is `create-qorechain-dapp`. If the Fest's checks need that template's markers,
generate a project with it and move `apps/web/src` and `packages/*` into it; the code uses no framework-specific APIs.

## Credits

* Photos: Pexels contributors (Pexels licence).
* Fonts: Plus Jakarta Sans, Geist Mono (SIL Open Font License), loaded from Google Fonts.
* QR algorithm follows Project Nayuki's public reference design (MIT).
* QoreX API as documented at docs.qorechain.io/qorex/dapp-integration.

MIT © 2026 Sealed contributors
