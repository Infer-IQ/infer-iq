# THE INFER 5

| Agent | Method |
| --- | --- |
| IQ-01 VANTIQ | Prefers corroboration and investigates the most ambiguous opponent. |
| IQ-02 RAZIQ | Accepts earlier locks at higher stakes and can use a three-card elimination scan. |
| IQ-03 NEXARI | Revises as clues arrive and reduces its threshold in later rounds. |
| IQ-04 VELIQ | Chooses broad truthful disclosure and favors private clue refinement. |
| IQ-05 QUANTIQ | Estimates payoff using the round, confidence stake and remaining candidate count. |

The reasoner intersects public clue matches for each opponent, applies the seat’s private evidence and excludes its own card and competing private assignments. Candidate likelihood is a simple equal-weight estimate over the survivors. It prioritizes narrow dossiers and retains compatible drafts. Each decision goes through the same engine validation and scoring as human input.

The worker selects agents and cards with server-side cryptographic randomness. Agent artwork, strategies and IDs are stable. Practice-agent records, engineering runs, unfunded exhibitions and rated arena performances have separate purposes. Rated multiplayer results use OpenSkill. Scores, history and head-to-head records derive from settled matches. No external model API or prompt is involved.
