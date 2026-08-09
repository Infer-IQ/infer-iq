# Infer-IQ — Landing Page Build Specification v1

## 1. Goal
Create a premium, cinematic, low-friction landing page that makes visitors understand the *feeling* of Infer-IQ before they understand every rule.

The page has one conversion goal:

**Make the visitor want to play one match.**

The page should not attempt to explain the entire future startup, blockchain architecture, economy, creator system, or every game rule.

---

## 2. Brand experience
Infer-IQ should feel:
- intelligent
- mysterious
- culturally aware
- competitive
- social
- premium
- modern
- confident

It should NOT feel:
- casino-like
- crypto-first
- corporate SaaS
- children's trivia
- cluttered gaming HUD
- generic neon cyberpunk

The visitor should feel: **look closer** — not **move faster**.

---

## 3. Visual research synthesis
The final design should synthesize principles from three research directions without copying any of them.

### Reference family A — premium dark editorial structure
Use for:
- dark foundation
- negative space
- compact floating navigation
- large typography
- restrained sections
- scroll storytelling
- major statement reveal

### Reference family B — cinematic world switching
Use for:
- one dominant hero visual
- consistent visual anchor/composition
- environment/category transitions
- small world/category selectors
- UI layered over media

### Reference family C — selective conceal/reveal
Use for:
- masked partial reveals
- typography intersecting imagery
- restrained neutral palette + accent
- `01—05` phase progression
- compact CTA integration
- subtle texture/depth

Never reproduce third-party artwork, characters, branding, or exact layouts.

---

## 4. Site architecture
Recommended landing-page order:

1. Floating navigation
2. Hero — adaptive Culture Mix / Football / Music / Movies
3. Product fact metrics
4. Major statement reveal
5. How It Works — five phases (`01—05`)
6. Category worlds / What do you know best?
7. Confidence / certainty-over-time section
8. Competitive identity / profile preview
9. Optional live-match concept preview (lightweight, not a full game)
10. Final CTA
11. Minimal footer

Keep the total page intentional and relatively short. Avoid a feature-list marathon.

---

## 5. Hero — highest-priority section

### 5.1 Content
Headline:
`HOW SURE ARE YOU?`

Supporting line:
`Read the clues. Control what you reveal. Lock your prediction before everyone else.`

Primary CTA:
`PLAY NOW`

Category states:
- Culture Mix (default)
- Football
- Music
- Movies

### 5.2 Core visual concept
The hero must be image/media-led and cinematic.

Use a **non-character mystery anchor**: an abstract/obscured subject, object, environment, silhouette, layered glass-like form, fragmented cultural scene, or other non-animated-character composition associated with secrecy, misdirection, and selective revelation.

Do not use copyrighted movie characters/posters/assets. The emotional reference is stage magic, illusion, concealment, and revelation—not literal recreation of any movie.

### 5.3 Adaptive shell
The hero is one stable interface shell whose world adapts to category selection.

#### Fixed across all states
- headline placement/hierarchy
- navigation
- CTA placement
- category selector placement
- overall composition
- clue-chip geometry
- prediction/confidence UI placement
- typography system

#### Changes with category
- environment/background visual cues
- accent treatment
- lighting/texture
- clue-chip content
- example confidence/lock state
- subtle UI details/content

Design rule: **80% brand / 20% category personality.**

### 5.4 Culture Mix default
The opening state should subtly fuse Football, Music, and Movies in one master mystery composition.

Do not make it a literal collage. Blend cues through light, props, texture, architecture, framing, or abstract symbols.

When a visitor selects a category, that world's visual information moves into focus while other layers recede.

### 5.5 Category transitions
Transitions must feel like reveal/misdirection rather than a page swap:
- masks
- refraction
- foreground wipes
- focus shift
- selective color reveal
- light movement
- opacity/depth transitions

Avoid hard cuts unless deliberately used as a dramatic punctuation.

### 5.6 Clue overlays
Clues are real DOM elements layered over the visual.
They must:
- remain crisp at all resolutions
- reflow for mobile
- be keyboard/accessibility safe if interactive
- never be baked into background/video assets

Use a small number at once. Avoid orbiting so many chips that the hero becomes cluttered.

### 5.7 Confidence visual
Use an illustrative `??? — 40% / 60% / 80% / LOCKED` sequence to hint at the product's confidence mechanic.

Optional visual motif: as confidence increases, subtly reveal/sharpen/accent more of the hero mystery composition. This is symbolic only; it must not reveal an actual answer.

### 5.8 Hero responsiveness
Desktop:
- cinematic centerpiece dominates
- headline may intersect visual depth layers
- selectors can be lateral/vertical or below the frame

Mobile:
- preserve the headline impact
- reduce simultaneous clue chips
- keep category selector thumb-friendly
- no horizontal scroll
- hero still feels visual, not reduced to plain text
- avoid tiny overlaid labels

---

## 6. Navigation
Preferred links:
- Play
- How It Works
- Leaderboard
- Sign In

Visual direction:
- compact
- detached/floating treatment is preferred
- dark/translucent surface only if contrast remains strong
- no oversized navbar

On mobile, use a simple accessible menu pattern. Do not create a complicated animated nav that harms usability.

---

## 7. Product fact metrics
Immediately after or integrated beneath the hero, show only real product facts:

- `3–5` / Players
- `5` / Match Phases
- `3` / Deduction Tools

No fake traction, revenue, prize, or player statistics.

Visual treatment:
- compact
- understated
- editorial
- not three giant SaaS cards

---

## 8. Major statement section
Approved text:

`Every clue reveals something. Every prediction reveals how you think.`

Visual direction:
- oversized typography
- lots of negative space
- progressive word/phrase reveal as user scrolls
- reduced-motion fallback must show the complete statement immediately
- do not turn it into a gimmicky kinetic-type demo

---

## 9. How It Works — 01 to 05
This is where visitors learn the match structure without reading a rulebook.

Use a visible progression treatment inspired by `01 — 05`.

Phases:
1. First Reveal
2. Second Reveal
3. Deduction
4. Final Reveal
5. Lock In

Interaction options:
- scroll-controlled progression
- click/tap through phases
- accordion/timeline hybrid

Do not build five large identical feature cards.

Each phase should have one concise sentence from `COPY_DECK.md` and one small visual state/demo.

The `03 — Deduction` visual should acknowledge the three deduction tools:
- Private Investigation
- Elimination Scan
- Clue Deep Dive

Do not over-explain their full logic here.

---

## 10. Category Worlds section
Heading:
`What do you know best?`

Support:
`The same deduction game. Different worlds of knowledge.`

Initial categories:
- Football
- Music
- Movies

Show example card pools, e.g.:
- Football → Clubs · Players · Historic Matches
- Music → Artists · Albums · Songs
- Movies → Films · Actors · Characters

This section may reuse the adaptive-category visual system from the hero, but should not simply duplicate the hero interaction.

---

## 11. Confidence section
Purpose: explain what makes Infer-IQ different from a normal guessing game.

Core message:
`Knowing the answer isn't enough.`

Explain that players build a private belief and confidence over time and decide when evidence is strong enough to lock.

Illustrative progression:
- Round 1 — 40%
- Round 2 — 60%
- Deduction — 80%
- LOCKED

Do not publish scoring point values yet.

Visual treatment:
- elegant progression, not a financial chart
- no red/green trading-market clichés
- reveal certainty as a decision process

---

## 12. Competitive identity section
Purpose: communicate that matches build reputation, not only isolated wins.

Show a clearly fictional/demo profile card with examples such as:
- category strength
- accuracy
- confidence calibration
- playstyle/archetype

Do not use fake real-user claims.

Possible copy:
`Your decisions become your profile.`

Keep this section secondary to the core game.

---

## 13. Optional live-match preview
If it improves the build without clutter, show a lightweight spectator-style preview containing:
- 3–5 player identifiers
- a few revealed clues
- one round label/timer
- private answers hidden

The purpose is to let visitors mentally begin deducing before playing.

This must be a visual demo, not a full game engine.

If the section weakens page focus, omit it from v1.

---

## 14. Final CTA
Heading:
`Think you've figured it out?`

CTA:
`PLAY NOW`

Keep the final CTA simple and integrated with the visual language.

---

## 15. Color system
Do not hard-code a bright category theme across the entire page.

Use:
- near-black / charcoal foundation
- off-white primary text
- muted secondary text
- subtle border/surface system
- one primary Infer-IQ accent
- controlled category accent variations

Category color should influence the world, not replace the brand.

---

## 16. Typography
Direction:
- strong editorial display face for major statements
- highly readable sans-serif for UI/body
- avoid novelty/game fonts
- avoid copying fonts solely because references use them

The final font choice should support:
- mystery/premium tone
- large uppercase `HOW SURE ARE YOU?`
- compact readable clue chips
- mobile clarity

If no brand font is provided, choose high-quality open-source fonts and document the choice.

---

## 17. Interaction and motion details
Every animation needs a purpose.

Use motion for:
- category focus changes
- conceal/reveal
- clue-state changes
- phase progression
- confidence/lock state
- section entrances

Avoid:
- constant bobbing
- excessive cursor effects
- autoplay sound
- unnecessary 3D/WebGL if CSS/media accomplishes the goal
- performance-heavy effects that degrade mobile

Aim for smooth 60fps interactions where practical.

---

## 18. Asset architecture
Design the hero so final original imagery/video can be swapped in later without rewriting the page.

Recommended:
- media component with category-state assets
- DOM overlay layer for clues/predictions/selectors
- graceful static fallback
- responsive `<picture>`/optimized image handling where applicable
- poster frame for video

Do not make final layout dimensions depend on a specific third-party screenshot.

---

## 19. Technical quality
- TypeScript strictness where reasonable
- reusable components
- CSS/design tokens instead of scattered magic values
- no duplicated section logic
- image optimization
- defer non-critical media
- avoid cumulative layout shift
- accessible controls
- reduced-motion support
- semantic HTML
- basic metadata/SEO
- useful page title and description

Do not prematurely create complex global state.

---

## 20. Suggested component map
This is a recommendation, not a mandatory exact file structure:

- `SiteNav`
- `Hero`
  - `CategorySelector`
  - `MysteryMedia`
  - `ClueOverlay`
  - `ConfidenceState`
- `ProductMetrics`
- `StatementReveal`
- `MatchPhases`
- `CategoryWorlds`
- `ConfidenceStory`
- `ProfilePreview`
- `LiveMatchPreview` (optional)
- `FinalCTA`
- `SiteFooter`

Keep components focused and composable.

---

## 21. Acceptance criteria
The landing page is ready for review when all of the following are true:

### Brand/message
- [ ] `Infer-IQ` is presented consistently.
- [ ] `HOW SURE ARE YOU?` is the dominant hero statement.
- [ ] Supporting hero copy is correct.
- [ ] The page feels game-first, not crypto-first.

### Hero
- [ ] Culture Mix is the default state.
- [ ] Football, Music, and Movies states work.
- [ ] Category switching changes the world without changing the site shell.
- [ ] Hero transitions use suspense/reveal language, not racing language.
- [ ] No animated characters are used.
- [ ] Clue/confidence text is real DOM UI.
- [ ] Hero works on desktop and mobile.

### Page structure
- [ ] Product facts show 3–5 Players, 5 Match Phases, 3 Deduction Tools.
- [ ] Major statement uses approved copy.
- [ ] Five match phases are clearly represented as 01–05.
- [ ] Confidence-over-time concept is understandable.
- [ ] Category breadth is visible.
- [ ] Final CTA is clear.

### Integrity
- [ ] No fake user/financial/traction statistics.
- [ ] No third-party reference artwork is shipped as production media.
- [ ] No blockchain/wallet/payment UI has been added.
- [ ] No unapproved product claims are invented.

### Quality
- [ ] Keyboard navigation works.
- [ ] Focus states are visible.
- [ ] Reduced-motion mode works.
- [ ] No horizontal overflow at 320px.
- [ ] Production build succeeds.
- [ ] Lint/type checks succeed.
- [ ] Major layout shift is avoided.

---

## 22. Review philosophy
Do not judge the page by whether it contains every idea in the product roadmap.

Judge it by these questions:
1. Does a first-time visitor understand that something is hidden and must be inferred?
2. Do they understand that they control what they reveal?
3. Do they understand that confidence/timing matters?
4. Do they see that the same game spans Football, Music, Movies, and eventually more?
5. Does the design feel premium and distinctive?
6. Do they want to click `PLAY NOW`?

If the answer to any is no, iterate before adding more sections.
