# Infer-IQ landing page

An original, responsive marketing landing page for Infer-IQ. It is intentionally
game-first and uses no wallet, payments, blockchain, or third-party production
media.

## Run locally

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

## Checks

```bash
npm run lint
npm run typecheck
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
