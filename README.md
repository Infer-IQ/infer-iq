# Infer-IQ

Infer-IQ includes the original responsive marketing page plus the Milestone 1
game-room and match-state foundation. The prototype is intentionally game-first
and uses no wallet, payments, blockchain, or third-party production media.

## Run locally

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

Prototype routes:

- `/play` — start a production-safe three-player Football Practice Match
- `/play/room/[roomId]` — lobby, private player view, and match flow

Standard development rooms still use process-local repositories and are not a
production multiplayer backend. Practice Match sessions run the same domain
engine in tab-local session storage so a single player can play reliably across
serverless requests and refreshes without introducing a database. Closing the
tab or leaving the match ends that local session.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Design and asset notes

- **Type:** Manrope Variable is the readable UI/body face and Bodoni Moda
  Variable is the editorial display face. Both are bundled locally from
  Fontsource, so the page does not need a runtime font request.
- **Hero media:** The `Cipher Prism` is a CSS-only, replaceable non-character
  placeholder. Its scene and accent are driven by the active category in
  `app/page.tsx`; future original media can replace the decorative scene layer
  without changing any clue, confidence, selector, or CTA UI.
- **Research media:** supplied visual references remain private research files
  and are ignored from the product source/build.
