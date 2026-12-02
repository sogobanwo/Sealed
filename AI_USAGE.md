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

"Type it like you'd say it" turns *"2 bags rice 45k each, 1 groundnut oil 8500"* into receipt lines. It is a
deterministic parser that runs on the seller's device (Sealed has no backend, so no API key is ever shipped). The
result is a **draft**: nothing is sealed until the seller has reviewed the lines and approved the transaction in
QoreX.

## Known limits of AI-written code here

* The SealedRegistry contract and the QoreX EVM integration follow QoreChain's EVM development, EVM precompiles
  and QoreX dApp-integration docs. The contract is tested in Foundry with the PQC precompile mocked; the app is
  tested against a mock EVM node and a mock QoreX provider. The live testnet RPC and the precompile's
  four-value return were checked by hand, but a real deploy and seal through QoreX still need a run on testnet.
* QoreChain does not document its EVM hardfork, so the contract is compiled for `paris` (no `PUSH0`).
