# Infer-IQ — Codex Start Here

This file preserves the original landing-page brief. Use the [README](README.md) and [judge guide](HACKATHON.md) for the deployed release and local installation.

## Objective
Build the first production-quality **landing page** for **Infer-IQ**, a competitive deduction platform where players read clues, control what they reveal, infer hidden cards, express confidence, and lock predictions.

This package is the source of truth for the landing-page build. Do not invent product mechanics that conflict with these files.

## Read in this order
1. `AGENTS.md` — non-negotiable engineering and design rules.
2. `PRODUCT_CONTEXT.md` — what Infer-IQ is and how the core game works.
3. `LANDING_PAGE_SPEC.md` — exact landing-page information architecture, interactions, visual direction, copy, responsive behavior, and acceptance criteria.
4. `COPY_DECK.md` — approved copy and labels.
5. `design-references/README.md` — how to use visual references without copying them.

## First task for Codex
Implement the landing page described in `LANDING_PAGE_SPEC.md` as a polished, responsive, accessible website.

### Important
- Infer-IQ is **game-first**, not crypto-first.
- Do not add wallet-connect, token, blockchain, gambling, deposit, withdrawal, or payment UI to this landing-page build.
- Do not use animated characters.
- Do not copy third-party reference artwork, branding, layouts, or proprietary assets.
- Reference images/videos are inspiration only.
- If original cinematic hero assets are not yet available, create a high-quality **replaceable visual placeholder system** using CSS/gradients/masks/lighting/abstract silhouettes. Do not substitute copyrighted reference images as production assets.
- Any text, clue chips, confidence values, labels, category selectors, and CTA copy must be real HTML/UI, never baked into generated imagery.

## Recommended implementation stack
Use a modern React web stack suitable for the future full product:
- Next.js (App Router)
- TypeScript
- Tailwind CSS
- Motion/Framer Motion or an equivalent lightweight React animation library for intentional transitions

Use current stable packages available in the environment; avoid unnecessary dependencies.

## Build approach
1. Inspect the repository and these specification files.
2. Establish design tokens and component structure first.
3. Build the page section by section.
4. Implement responsive behavior from desktop down to 320px width.
5. Add reduced-motion support.
6. Run lint/type checks/build.
7. Review against the acceptance checklist in `LANDING_PAGE_SPEC.md`.

## Do not overbuild
This milestone is the **marketing/landing experience only**. Do not build the complete game engine, blockchain stack, wallet layer, economy, or account backend yet.
