# AGENTS.md — Infer-IQ

## Project mission
Infer-IQ is a competitive social-deduction platform built around incomplete information, inference, confidence, timing, and controlled revelation.

The landing page must make a visitor understand the feeling of the game quickly and want to play one match.

## Product principles
- Game first. Technology stays in the background.
- Simple to understand; deep to master.
- Low-friction, premium, cinematic, social, intelligent.
- The experience should feel like mystery + culture + competition, not casino + crypto.
- Copy should be concise and confident.
- Complexity should come from the game, not the navigation.

## Visual principles
- Dark premium foundation with substantial negative space.
- Cinematic hero as the dominant visual moment.
- One consistent brand shell; category worlds adapt inside it.
- Selective conceal/reveal is a core visual motif.
- Restrained neutral palette with one controlled accent system.
- Category accents may shift, but the site must never feel like three unrelated brands.
- Large editorial typography may intersect/overlap visual layers when legibility is preserved.
- Use texture, light, refraction, masks, blur, focus, shadows, and layered depth intentionally.
- No animated characters.
- No racing/speed aesthetic.
- No casino aesthetic.
- No generic cyberpunk/Web3 aesthetic.
- No excessive gradients, glow, glassmorphism, or card clutter.

## Motion principles
Motion should communicate suspense, focus, reveal, and certainty:
- slow camera-like drift
- masked reveals
- focus changes
- subtle foreground wipes
- refraction/conceal-reveal transitions
- clue-chip appearance/disappearance
- confidence state transitions

Avoid:
- frantic parallax
- constant floating elements
- racing speed lines
- decorative animation without meaning

Respect `prefers-reduced-motion`.

## Hero rules
Approved hero copy:
- `HOW SURE ARE YOU?`
- `Read the clues. Control what you reveal. Lock your prediction before everyone else.`
- Primary CTA: `PLAY NOW`

The default hero state is **Culture Mix**. It subtly fuses football, music, and movie cues in one mysterious composition. Category selectors let visitors focus the same hero shell into:
- Football
- Music
- Movies

When categories change, preserve layout and hierarchy. Adapt only:
- environment/visual world
- accent
- clue content
- prediction/confidence example
- subtle texture/lighting

Clue text must remain DOM/UI text, not part of background art.

## Brand
Official working brand name: **Infer-IQ**.
Do not rename it.

## Copy integrity
Do not invent fake traction, fake user counts, fake winnings, or fake testimonials.
Use product facts for metrics.

Approved product metrics:
- `3–5` — Players
- `5` — Match Phases
- `3` — Deduction Tools

Approved statement:
- `Every clue reveals something. Every prediction reveals how you think.`

## Scope exclusions for this build
Do NOT implement:
- wallets
- blockchain
- Monad
- USDC/USDT
- deposits or withdrawals
- wagering/payment logic
- referrals
- creator monetization
- full matchmaking backend
- full authentication backend
- NFT gating
- tokenomics

Navigation/CTA routes may be stubs if the corresponding product screens do not exist yet.

## Accessibility and quality
- Semantic landmarks and heading order.
- Keyboard-accessible interactive elements.
- Visible focus states.
- Contrast suitable for dark UI.
- Alt text where images are informational.
- No text embedded in hero artwork.
- Mobile-first responsive behavior.
- Avoid horizontal overflow at 320px.
- Run lint, type check, and production build before declaring complete.

## Reference policy
Reference material is provided to extract design principles, not to reproduce third-party work.
Never ship third-party reference screenshots/videos as production content.
