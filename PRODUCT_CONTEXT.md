# Infer-IQ — Product Context

## One-line definition
Infer-IQ is a competitive deduction platform where players manage hidden information, reveal truthful clues strategically, infer other players' hidden cards, express confidence, and decide when to lock predictions.

## Positioning
**Knowledge becomes competition. Deduction becomes a measurable skill.**

Infer-IQ is not intended to feel like a trivia quiz, a traditional prediction market, a casino, or a generic Web3 game.

The core skill is making high-quality decisions before complete information is available.

## Core player skills
- deduction
- reasoning
- information management
- confidence calibration
- timing
- pattern recognition
- decision-making under uncertainty

## Topics / card pools
Players choose a topic and a more specific card pool so everyone knows the universe they are narrowing down.

Examples:
- Football → Clubs
- Football → Players
- Football → Historic Matches
- Music → Artists
- Movies → Actors
- History → Events

Long-term categories can expand to anime, basketball, crypto, science, pop culture, and more.

## Room sizes
Current Gameplay v1 supports:
- 3 players
- 4 players
- 5 players

Maximum: 5.

Cards are unique within a match; no two players may hold the same hidden card.

## Match structure — Gameplay v1
A match has five phases.

### Round 1 — First System Clue Round
- Each player simultaneously receives 4 truthful clue options derived from their own hidden card.
- Players have a short clue-selection timer (working target ~15s) to choose exactly one clue.
- They receive an `Are you sure?` confirmation before final submission.
- If a player does not submit in time, the system randomly selects one of their 4 clues, risking a stronger reveal.
- When the selection timer ends, all chosen clues reveal simultaneously.
- The remaining portion of the roughly 60-second round is used to study public dossiers, update private current predictions/confidence, and optionally lock a prediction.

### Round 2 — Second System Clue Round
Same structure, with somewhat stronger/more narrowing clues than Round 1.

### Round 3 — Deduction Phase
60 seconds. No new public system clue.

Each player may choose exactly ONE of three deduction lifelines for the match:
1. **Private Investigation** — choose one opponent, choose one structured high-value question, receive a truthful private answer directly from the backend.
2. **Elimination Scan** — choose one opponent and submit three candidate cards; the system privately identifies one candidate that is definitely incorrect.
3. **Clue Deep Dive** — choose one opponent and one previously revealed public clue; receive a slightly more specific private expansion of that clue.

Players use the same 60 seconds to inspect dossiers, analyze, update current predictions/confidence, and optionally lock predictions. If they fail to use a lifeline before time expires, the opportunity is lost.

### Round 4 — Final System Clue Round
Same clue-choice/reveal structure, with the strongest public clue tier of the match while avoiding obvious giveaways.

### Round 5 — Final Lock-In
No new information. Players finalize any remaining predictions.

## Prediction model
### Current prediction
A private, editable belief tracked across rounds, for example:
- Sophia = Barcelona
- Confidence = 60%

The system tracks belief changes and certainty over time.

### Locked prediction
A committed prediction. Once locked, it cannot be changed.

Correct earlier locks should eventually score more than correct later locks because they were made with less information. Exact scoring is not part of the landing-page milestone.

## Public dossiers
Each opponent has an organized dossier rather than an endless feed. A dossier can contain:
- public clues by round
- private information the viewer personally earned
- current private prediction/confidence
- locked prediction state

## Long-term identity
Infer-IQ can eventually measure:
- early accuracy
- deduction stability
- confidence calibration
- adaptability
- average discovery round
- category expertise
- early/late lock behavior

This is why the brand can eventually support a concept such as a player's "Infer-IQ" score/rating, but the landing page should not claim to measure clinical or standardized IQ.
