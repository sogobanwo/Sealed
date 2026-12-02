# sealed.

**Receipts nobody can fake.** Sealed lets a market seller seal every sale in a smart contract on QoreChain, from
a wallet that holds a post-quantum **ML-DSA-87** key. The buyer scans the QR with any phone camera, with no app and
no wallet, and sees at once whether the receipt is real or exactly what was changed.

Built for the **QoreChain Developer Fest, Quantum Pass** category. No backend: the app is a static site that talks
straight to the chain.

> A sealed receipt proves *the seller issued this exact receipt and nobody changed it*. It is **not** a bank
> alert: sellers confirm the money in their bank app before sealing. The app says this on every verified screen.

---

## How it works

```
Seller (QoreX)                         QoreChain testnet (diana, EVM chain 9800)            Buyer (any phone)
──────────────                         ─────────────────────────────────────────            ─────────────────
1. Build receipt ─► canonical JSON ─► SHA-256 fingerprint
2. QoreX eth_sendTransaction:
   SealedRegistry.seal(fingerprint, total)  ─────►  chain admits it only if the seller has
                                                    an ML-DSA-87 key + open PQC window;
                                                    contract checks the key (0x…0a02) and
                                                    emits Sealed(fp, seller, total)
3. QR = https://<app>/#/v/<receipt base64url>.<txHash>  ──────────────────────────────────►  4. scan
                                                    eth_getTransactionReceipt(txHash)  ◄──  5. read the Sealed event
                                                                                            6. recompute fingerprint,
                                                                                               compare with the event,
                                                                                               seller, PQC → ✅ / ❌
```

* **The contract:** [`contracts/src/SealedRegistry.sol`](contracts/src/SealedRegistry.sol). `seal(bytes32 fingerprint,
  uint64 total)` stores the seal under the sender's address and emits `Sealed`. With `requirePqc` on (the default
  for testnet), it refuses sellers without an ML-DSA-87 key registered on QoreChain, read from the PQC key-status
  precompile at `0x…0a02`. Seals are keyed by seller, so nobody can block another seller's fingerprint.
* **Privacy:** only the fingerprint and the total go on chain. Items and names travel in the URL *fragment*
  (`#…`), which browsers never send to any server.
* **Tamper detection:** change one digit and the fingerprint no longer matches the `Sealed` event. Because the
  sealed total is in the event, the buyer is shown *"Shown on this copy ₦994,800 · Seller sealed ₦99,800"*.
* **Post-quantum:** QoreChain only admits an EVM transaction from an account with a registered ML-DSA-87 key and an
  authorisation window that QoreX opens with a hybrid (secp256k1 + ML-DSA-87) native transaction. The contract checks
  the key again, so every seal comes from a post-quantum account. The EVM transaction itself is signed classically
  (secp256k1), as QoreX documents.
* **Only the real contract counts:** the verifier reads the `Sealed` event only from the configured registry
  address, so a look-alike event from another contract is ignored.
* **Why not put the signature in the QR?** An ML-DSA-87 signature is 4,627 bytes; a QR code tops out at 2,331
  bytes at error-correction level M. The chain holds the proof; the QR holds a ~500-character link.

## Monorepo

| Path | What it is |
|---|---|
| `contracts` | `SealedRegistry.sol` (Foundry), its tests, and `export.mjs`, which writes the bytecode and selectors the app needs into `packages/chain/src/registry.generated.ts`. |
| `packages/core` | Receipt model, canonical JSON + SHA-256 fingerprint, share-link codec, verifier, "type it like you'd say it" sale parser. Zero dependencies. |
| `packages/chain` | QoreX EVM provider (EIP-6963), hand-written ABI encoding for `seal`, JSON-RPC reader for the `Sealed` event, demo mode. |
| `packages/qr` | QR code generator (byte mode, v1–40), so the app needs no QR library. Checked against OpenCV's decoders. |
| `apps/web` | React 19 app bundled with esbuild, deployed as static files: landing page, seller checkout, sealing flow, sealed receipt + QR, receipt history, buyer verify page, scanner, settings, contract deploy page, dark mode, motion. |
| `e2e` | Playwright end-to-end test with a mock QoreChain EVM node and a mock QoreX wallet. |

## Run it

Requires **Node 22.6+**. Foundry (`forge`, `cast`) is only needed to change the contract.

```bash
npm install
npm run dev            # http://localhost:5173, rebuilds on save
```

### Deploy the contract (once)

QoreChain refuses EVM transactions from accounts without a post-quantum key and an open authorisation window, so a
plain private-key script cannot deploy. Deploy from the app instead, through QoreX:

1. Install **QoreX** (browser extension, or the QoreX mobile app's browser).
2. Switch QoreX to testnet: *app → Settings → "Use testnet (developers)"*, or *extension → Developer mode → "Switch to testnet (diana)"*.
3. Use an account **imported from MetaMask** (EVM accounts; coin type 60) and set up its **ML-DSA** key in QoreX.
4. Get free test QOR from the faucet linked at [build.qorechain.io](https://build.qorechain.io).
5. Open the app at **`#/deploy`** (or *Settings → Network → Deploy contract*) and press **Deploy with QoreX**.
6. Copy the `config.js` snippet it shows into `apps/web/public/config.js` (or straight into `dist/config.js` on your host):

```js
window.__SEALED__ = { network: { registry: '0x…your contract…' } };
```

Every seller and buyer then uses that one contract.

### Host it (no backend)

```bash
npm run build          # writes apps/web/dist
```

Upload `apps/web/dist` to any static host (Vercel, Netlify, GitHub Pages, Cloudflare Pages, S3). The app reads
QoreChain through the public RPC `https://evm-testnet.qore.host`, which allows browser requests. QR links use the
page's own address; set `publicUrl` in `config.js` if receipts should point somewhere else.

### Seal a receipt

Open the app → **New sale** → add items → **Seal receipt** → approve in QoreX → scan the QR with a phone.

No wallet yet? **Settings → Wallet → Demo mode** seals without touching the chain. A demo receipt's id carries its
own seal (`DEMO-<fingerprint>-<total>-<address>`), so it can be checked on another phone with no server; every
screen labels it "Demo".

### Configuration (`config.js`)

| Key | Default | |
|---|---|---|
| `network.registry` | empty | SealedRegistry address. Required for sealing with QoreX |
| `network.rpc` | `https://evm-testnet.qore.host` | EVM JSON-RPC used to read seals back |
| `network.evmChainId` | `9800` | QoreX must be on this chain (`9801` is mainnet) |
| `network.chainId` | `qorechain-diana` | Network name written into each receipt |
| `network.explorer` | `https://explore.qore.network` | "View on explorer" links |
| `publicUrl` | this page's address | Base URL written into QR links |

The seller can also change the contract and RPC in **Settings → Network**.

### Changing the contract

```bash
npm run contract:test   # forge test
npm run contract:build  # recompile and regenerate packages/chain/src/registry.generated.ts
```

Then deploy the new version from `#/deploy`.

## Tests

```bash
npm run contract:test  # 7 Foundry tests for SealedRegistry (PQC precompile mocked)
npm test               # unit tests: core, chain (ABI checked against cast), QR
npm run test:e2e       # full browser flow (first time: npx playwright install chromium)
npm run test:qr        # decode every QR version 1–30 with OpenCV (pip install opencv-contrib-python numpy)
npm run typecheck
npm run check          # typecheck, unit, build, e2e
```

The end-to-end test serves the built static app with no backend, against a mock QoreChain EVM node and a mock
QoreX wallet announced over EIP-6963. It deploys the contract from the deploy page, seals a receipt and checks the
`seal(bytes32,uint64)` calldata, opens the QR link on a phone-sized browser and expects **Verified**. It then
forges a higher amount and expects **Don't trust** with both totals shown, and also covers unknown transactions,
broken links, wallet rejection, demo mode across two browsers, receipt history, dark mode and the phone layout.
Screenshots land in `e2e/artifacts/`.

## Fest submission checklist

- [x] SealedRegistry contract with tests; every seal comes from an account with an ML-DSA-87 key
- [x] Public repo, MIT licence, README, AI_USAGE.md
- [x] SealedRegistry deployed on testnet (qorechain-diana, EVM 9800): `0x87beff6645a9cd51a121daa4136198d9c96814d3` (`requirePqc` on)
- [x] Demo video: https://youtu.be/x6M-0Dn7VL8
- [x] Live seal on testnet, block 11,153,169, from seller `0x1449d90660020094959b6e788da1a667b817a637`, receipt total ₦17,550, `pqcProven` true:
  EVM tx [`0xb3ec467aa991b28876cbc672e3ab0b083279556146cb39d3b87692d0a4d955c5`](https://explore.qore.network/tx/0xb3ec467aa991b28876cbc672e3ab0b083279556146cb39d3b87692d0a4d955c5?network=testnet)
  (QoreChain tx `74AA953DC67B0FB194BC1C419ACFA517CFAC89286A86CA6CDE33FECF43AE6993`)
- [x] Footer links point to the repo, README, demo video and AI_USAGE.md

## Credits

* Photos: Pexels contributors (Pexels licence).
* Fonts: Plus Jakarta Sans, Geist Mono (SIL Open Font License), loaded from Google Fonts.
* QR algorithm follows Project Nayuki's public reference design (MIT).
* QoreX and QoreChain EVM APIs as documented at docs.qorechain.io (QoreX dApp integration, EVM development, EVM precompiles).

MIT © 2026 Sealed contributors
