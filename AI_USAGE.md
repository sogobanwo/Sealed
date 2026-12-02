# How AI was used to build Sealed

Sealed was built in about a day with **Claude** (Anthropic) working as a pair designer and engineer. This file
records what the AI did, what the human did, and how the output was checked.

## Workflow

1. **Research.** Claude ran a research pass on payment-receipt UX, QR verification patterns, post-quantum trust
   cues, and the QoreChain/QoreX developer docs. The findings fixed the core design decisions: put a *link* in
   the QR, not the 4,627-byte signature; verify by reading the chain; be honest that a seal is not a bank alert.
2. **Design.** Claude produced the UI on a design canvas: logo, landing page, seller checkout, sealing flow,
   buyer verify screens, mobile layouts, dark mode, motion. The human art-directed it. The first dark-themed
   design was rejected and replaced with a light grocery-shop style after the human supplied a reference, and the
   human chose and supplied the photographs.
3. **Engineering.** Claude wrote the monorepo from the design: core, chain adapter, QR encoder, web app, server
   and tests. The human set the scope ("a fully working product, end to end") and the target (QoreChain
   Developer Fest, Quantum Pass).
4. **Verification.** Every layer is tested. 28 unit tests cover the core, chain, QR and server. The QR encoder is
   cross-checked by decoding every version 1–30 with three OpenCV decoders. A Playwright end-to-end run drives
   the real app against a mock QoreChain node and a mock QoreX wallet, and the screenshots were reviewed for
   visual bugs (one was found: entrance animations had not finished when screenshots were taken).

## What the AI generated

* All TypeScript/React code, CSS, the server, tests and docs in this repository.
* The design system (tokens in `apps/web/public/styles/theme.css`, motion in `motion.css`) and the logo.

## What the human contributed

* Product direction, the market-seller use case, design feedback and the reference style.
* The photos (sourced from Pexels).
* Running the product on a real QoreX wallet and QoreChain testnet, recording the demo, and submitting.

## In-product AI

"Type it like you'd say it" turns *"2 bags rice 45k each, 1 groundnut oil 8500"* into receipt lines. It runs a
deterministic on-device parser by default. With `ANTHROPIC_API_KEY` set, the server asks Claude first and
validates its JSON before using it. Either way the result is a **draft**: nothing is sealed until the seller has
reviewed the lines and approved the transaction in QoreX.

## Known limits of AI-written code here

* The QoreX integration follows the published dApp-integration guide and is tested against a mock that follows
  the same contract. The exact shape of the `pqc_hybrid_verify` event attributes is parsed defensively
  (`status`/`result`/`verified`, plain or base64) because it could not be confirmed offline.
* The React type check (`npm run typecheck`) needs `@types/react`, which was not available in the offline build
  sandbox. It was type-checked against stand-in React types; run it once after `npm install`.
