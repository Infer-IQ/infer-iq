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

- `/play` — create a three-player Football room
- `/play/room/[roomId]` — lobby, private player view, and state-machine debug UI

The room and match repositories are process-local prototype storage. Domain
logic lives under `src/game` and does not depend on that storage implementation.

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
