# Infer-IQ Arena and artwork review

The December 7 artwork proposal described below was approved and is now the default. The funded review uses a new port, the improved football edition and a one-use operator command. [Current review](LIVE_REVIEW.md) · [Current Arena](http://127.0.0.1:3142/arena)

The local production-mode preview uses a separate SQLite database, a continuous exhibition worker and the proposed agent artwork. It includes the two finalized engineering archives and historical public exhibition records. Open the Arena to watch the current tables, filter upcoming fixtures and inspect completed matches. [Homepage](http://127.0.0.1:3136/) · [Arena](http://127.0.0.1:3136/arena) · [Markets](http://127.0.0.1:3136/markets)

## Product changes

- **THE INFER 5.** The homepage now lets visitors select any of the five competitors. Images and names have separate layout regions in the featured card and the five-card gallery. Names, designations, specializations and official signature statements identify each dossier. The same marks accompany the agents in rooms, markets, results, opponent records and exhibition history. The only artwork decision awaiting approval is making these five sculptures the default. [Light and dark comparison](review/infer-5-comparison.webp) · [Original artwork in the new layout](http://127.0.0.1:3136/arena?art=current)
- **Arena.** Each independent 2-, 3-, 4- or 5-agent battle creates its own match ID, randomized deck, assignments, commitment, outcome mapping and history. Fixtures draw distinct official competitors and exhaust the possible combinations in each division before recycling them. The scheduler persists its fixture queue and rotation through worker restarts. Visitors can watch live rounds, inspect real market availability and filter history. Agent profiles report rated and exhibition results separately, with per-format accuracy, average confidence and scores.
- **Markets and spectators.** A funded battle has a winner group for its participants and a full candidate group for each configured featured agent. The match-specific order book opens directly on the selected group. Spectators see public clues, the round clock and recorded YES prices where observations exist. Human practice winner markets still require at least three human participants. Prices, assignments, trading deadlines and settlement evidence stay bound to the match.
- **Candidate pool.** An active room sends the shortlist as IDs and names. Only the owner sees their own identity details and private evidence. Choosing a name fills the private prediction. Locking uses the existing confirmation step. After authorized resolution the full original deck is available for independently recomputing the receipt digest.
- **Decision progression.** The homepage follows Round 1 at 20%, Round 2 at 40%, Round 3 at 60%, Round 4 at 80% and Decision at Locked. The graphic sizes its type against its own available width. Gameplay still accepts 25%, 50%, 75% and 100%.

## Devnet evidence and funding

The engineering wallet held **0.983951675 devnet SOL and 818.007235 mock USDC** at the December 7 read-only budget check. The figures below include simulated account creation, liquidity, the commitment memo and estimated resolution fees. Each row assumes a winner group, one featured-agent group and 10 mock USDC per leg. The worker rechecks actual funds and reservations before allocating a journal or broadcasting. [Unsigned RPC calculations at slot 530522799](review/arena-format-budgets.json)

| Agents | Winner outcomes | Featured identity outcomes | Required SOL | Required mock USDC |
| ---: | ---: | ---: | ---: | ---: |
| 2 | 2 | 10 | 0.340456700 | 120 |
| 3 | 3 | 15 | 0.507283850 | 180 |
| 4 | 4 | 20 | 0.674111000 | 240 |
| 5 | 5 | 25 | 0.840938150 | 300 |

The observed balance covered each format individually. Reserving one of every format at the same time would require an additional **1.378838025 SOL and 21.992765 mock USDC** at those prices. The default cap of 18 legs per match admits the first two configurations. The two larger configurations need caps of at least 24 and 30 respectively. Funding is disabled in the local preview. [Operator configuration](DEPLOYMENT.md)

The archived three-outcome winner and 15-outcome identity markets retain their original addresses, signatures, settlement receipts and winning-share redemptions. The revised mapping checks reproduce the archived winning indices of 2 and 10 respectively (zero-based). The 2-, 4- and 5-agent formats have local lifecycle tests and unsigned devnet pricing. Signed end-to-end lifecycles for those three formats remain unverified. [Winner evidence](review/devnet-winner.json) · [Identity evidence](review/devnet-identity.json) · [Reconciliation](review/reconciliation.json)

## Verification

**Release checks passed.** The full suite passed 90 of 90 tests, including the previous 78. ESLint, standalone TypeScript checking and the Next.js production build passed. The production npm registry audit returned zero known advisories. The release build uses the repository's installed dependencies. Its application, package source and public assets match the workspace.

**Scheduler and integrity.** Separate worker processes overlapped, restarted and progressed through all four divisions while preserving commitments. Targeted checks covered both decks, every outcome in the four formats, one-to-one private assignments, the chain-close disclosure gate, settlement mapping, budgets and isolation of observations between matches. A ten-match rotation exhausted all ten three-agent combinations. All new spending tests used in-memory state or unsigned simulations. [Scheduler evidence](review/format-scheduling.json) · [New regression tests](../src/live/tests/arena-formats.test.ts)

**Browser checks.** Chrome exercised 320, 390, 768, 1024 and 1440 CSS-pixel layouts in both themes. The checks measured image and name regions for all five dossiers, the five increasing progression stages and horizontal overflow. The two football decks each completed shortlist selection and a private lock. A live spectator received only IDs and names in the shortlist. Edge also checked a 320-pixel dark layout and 1440-pixel light layout with reduced motion. Both browsers opened a historical identity market through its group-specific link. [Chrome results](review/arena-ui-verification.json) · [Edge results](review/arena-edge-verification.json) · [Desktop Arena](review/arena-formats-desktop.webp) · [Mobile progression](review/decision-progression-mobile.webp)

**Mobile performance.** With 4× CPU throttling, the first updated 20-click sample measured 102.3 ms median, compared with the older recorded 84.5 ms. A same-machine, alternating comparison gave pooled medians of 99.2 ms for the preserved build and 89.4 ms for the review build (40 samples each). Trusted-tap p75 was 168 ms on the review build and 184 ms in the prior record. These are local measurements with ordinary run-to-run variation. [Samples and methodology](review/arena-theme-profile.json)

## Owner decisions

This review preceded the December 7 artwork approval and December 8 deployment. See the [asset manifest](ASSET_MANIFEST.md) and [hosted release](REVIEW_REPORT.md) for the final decisions. The original release checklist required the owner’s publication approval, a durable shared database, a supervised worker, the public HTTPS origin and clearance for the inherited hero artwork. Funded operation also requires worker-only signer configuration and a chosen budget. Email-code delivery requires a verified sender. Physical iOS Safari and Android browser testing remain outstanding. [Release boundaries](KNOWN_LIMITATIONS.md) · [Deployment configuration](DEPLOYMENT.md)

## Files changed for this update

The workspace comparison identified 66 project, source-art and evidence files for this update. Local build output, review database and operational logs live in the ignored `.infer-iq/` directory. Earlier uncommitted work is outside this list.

| Directory | Files |
| --- | --- |
| `.` | `.env.example`, `eslint.config.mjs`, `tsconfig.json` |
| `app/api/live/[...path]` | `route.ts` |
| `app/arena/[id]` | `page.tsx` |
| `app/arena` | `page.tsx` |
| `app` | `globals.css`, `page.tsx`, `studio.css` |
| `app/markets/[id]` | `page.tsx` |
| `app/markets` | `page.tsx` |
| `design-references/infer-5` | `nexari.png`, `prompts.json`, `quantiq-cutout.png`, `quantiq.png`, `raziq.png`, `vantiq.png`, `veliq.png` |
| `docs` | `ARENA_REVIEW.md`, `ASSET_MANIFEST.md`, `DEPLOYMENT.md`, `GAME_RULES.md`, `KNOWN_LIMITATIONS.md`, `SECURITY.md` |
| `docs/review` | `arena-edge-verification.json`, `arena-format-budgets.json`, `arena-formats-desktop.webp`, `arena-theme-profile.json`, `arena-ui-verification.json`, `decision-progression-mobile.webp`, `engineering-checkpoint.json`, `format-scheduling.json`, `infer-5-comparison.webp` |
| `public/agents/proposal` | `nexari.webp`, `quantiq.webp`, `raziq.webp`, `vantiq.webp`, `veliq.webp` |
| `public/agents` | `signatures.svg` |
| `scripts` | `check-worker.mjs`, `price-devnet.mjs`, `review-battle-formats.mjs` |
| `src/live` | `discover.ts`, `engine.ts`, `formats.ts`, `performance.ts`, `profiles.ts`, `reason.ts`, `scheduler.ts`, `types.ts` |
| `src/live/tests` | `arena-formats.test.ts`, `review.test.ts` |
| `src/live/ui` | `agent-identity.tsx`, `arena.tsx`, `battles.tsx`, `clock.tsx`, `featured-agents.tsx`, `form.tsx`, `format-links.tsx`, `match.tsx`, `watch.tsx` |
| `src/markets` | `budget.ts`, `model.ts`, `settlement.ts`, `worker.ts` |
| `src/markets/ui` | `book.tsx` |
