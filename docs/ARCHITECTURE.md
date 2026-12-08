# Architecture

The production frontend serves playinferiq.com. A separate Vercel daemon in `iad1` runs the Node 24 worker independently of browser sessions or development machines. Both services use the same Turso database. Only the worker receives the builder signer. [Live application](https://playinferiq.com) · [Deployment configuration](DEPLOYMENT.md)

The Next.js application serves static marketing and practice entry pages, a cookie-authenticated game API and dynamic public arena views. A separate Node worker advances due events, schedules arena matches and reconciles protocol transactions.

```mermaid
flowchart LR
    Player[Player browser] -->|Session and command ID| API[Next.js game API]
    API -->|Authorize, advance and project| DB[(Shared libSQL)]
    DB -->|Due rooms and signed job journal| Worker[Arena and market worker]
    Worker -->|Seat-scoped decisions and atomic results| DB
    Worker -->|Commit, seed, resolve| Chain[Solana devnet pm-AMM]
    Chain -->|Confirmed accounts and signatures| Worker
    Viewer[Spectator browser] -->|Public dossier and observed price| API
    Viewer -->|Reviewed wallet signature| Chain
    API -->|Verify fills and token holdings| Chain
```

| Boundary | Responsibility |
| --- | --- |
| `src/live/content` and `content.ts` | Frozen football records, source revisions, truthful fact predicates and coverage-aware clue offers. |
| `src/live/engine.ts`, `scoring.ts` | Room invariants, fixed deadlines, individual locks, privacy projections, results and assignment commitments. |
| `src/live/reason.ts` | Evidence-based agent actions over a projected seat view. |
| `src/live/service.ts`, `db.ts`, `accounts.ts` | Opaque sessions, command idempotency, ledger, archival and atomic persistence. |
| `src/live/scheduler.ts` | Browser-independent progression, leases, capacity and retry delays. |
| `src/markets` | Devnet checks, budgets, SDK instructions, signed transaction journal, prices, claims and wallet UI. |
| `app/api/live/[...path]` | Same-origin JSON commands and explicit private or public responses. |

**Persistence.** One libSQL database serves one persistent host locally or multiple Vercel and worker instances remotely. Unique constraints protect receipt signatures, command identifiers, settlement entries and per-match recordings. Transactions serialize writes across processes. Practice reservation and start commit together. Failed changes roll back. A monotonic room revision orders mutations. Public transitions and private updates carry separate visible revisions so one participant’s unseen prediction cannot invalidate another seat’s command.

**Time.** Human actions are stamped by the server. Bot decisions and timeout selections use scheduled event times. A worker restarting after a missed round processes events in order. Polling only transports authorized views. An unchanged poll returns a revision and server time. Each countdown renders independently of its dossier.

**Trust.** The server holds the private match state. An agent receives only a seat view. Spectators receive the public pool and clues. Completed market receipts include the salt, assignments, tie ordering, pool digest, market mapping and transaction links. Operator access to private storage remains a trust assumption.

**Restarts and archives.** A wallet retains a signed transaction until it can reconcile its signature. The market worker records each signed operation before broadcast and checks the existing group or leg on recovery. The public match report freezes the original room, so a later rematch cannot change a settled portfolio or price chart. The review import contains only terminal market jobs, public match reports, observations and indexed fills. [Recovery rules](PM_AMM_INTEGRATION.md) · [Public restore check](review/restore-check.json)

**Baseline.** Commit `2b4e2e0` contained the hero deck, themes, tab-local three-seat club practice, clue offers and prototype room endpoints. The new production routes use the durable engine. The milestone engine and its regression tests remain as historical code. The prototype viewer-switching API was retired.
