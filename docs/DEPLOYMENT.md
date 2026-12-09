# Run and operate Infer-IQ

The four-division release uses the continuous worker profile and the existing Solana devnet RPC. At the pre-activation funding check, the treasury covered the first four battles and their four successors. The scheduler checks spendable balances, reservations and rolling limits before each subsequent admission. [Continuous market operations](CONTINUOUS_MARKETS.md)

## Infer-IQ production hosting

The public Vercel project is `infer-iq1/infer-iq-l21k` at `playinferiq.com`. The separate `infer-iq1/infer-iq-arena-worker` project is configured for one supervised Node 24 daemon in `iad1`. Both projects use the same production Turso resource. The hosted release and its one-instance daemon were verified on December 8. [Public application](https://playinferiq.com) · [Production snapshot](review/production-handoff.json)

The application accepts the Marketplace pair `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, or the existing explicit `INFER_DATABASE_URL` and `INFER_DATABASE_TOKEN` pair. [Worker deployment configuration](../deploy/vercel-worker/vercel.json) · [Turso integration](https://vercel.com/marketplace/tursocloud/database)

Set `SOLANA_DEVNET_RPC=https://api.devnet.solana.com` and `INFER_PUBLIC_ORIGIN=https://playinferiq.com` on both projects. Set the expected builder public address on the worker. Its entrypoint accepts a mounted `INFER_BUILDER_KEYFILE` or a worker-only sensitive production variable named `INFER_BUILDER_KEY_JSON`. The container checks the signer’s public address, creates a private temporary file when necessary and starts the existing worker. The deployment bundle excludes local databases, environment files and signing credentials. [Worker entrypoint](../scripts/hosted-worker.mjs)

## Local review

Include `packages/unsigned-buffer`, `.npmrc` and `package-lock.json` in the build context. The checked-in npm configuration installs the local Solana codec as an ordinary dependency on Windows and Linux. The clean-install evidence was collected on Windows with Node 24.15.0 and npm 11.12.1. [Dependency verification](review/dependency-remediation.json)

Use Node 24 and npm. Install the lockfile on a clean checkout. From the project root run `npm run build`. Start the web process with `npm start` and a separate worker with `npm run worker`. Both must use the same persistent database. On a clean machine, `node scripts/review-archive.mjs --restore` imports the two earlier three-agent fixtures and the two-agent VELIQ–VANTIQ duel. The importer checks commitments, group addresses, saved duel signatures and existing observations and receipts. A repeat fills missing public rows and rejects conflicts. The private review database stays on the review machine.

The Phantom trading review uses [127.0.0.1:3142](http://127.0.0.1:3142/portfolio). The previous release review uses [127.0.0.1:3120](http://127.0.0.1:3120). Use one origin throughout a multiplayer session. Each participant should use an independent browser profile. Both loopback hostnames work when navigation, cookies and POST origin use the same hostname and port. A different device requires a reachable LAN or HTTPS host. An invited device's own loopback address points back to itself. [Funding and trading instructions](LIVE_REVIEW.md)

To reproduce that review port, run `npm start -- -H 127.0.0.1 -p 3120`. The hosted web process gets the public origin, database URL, database token and server RPC. The worker shares the database and funding limits. Mount signing credentials only on the worker. With a standalone Node host, configure the proxy to preserve Host and terminate HTTPS at the configured public origin. A hosted scheduler or process supervisor must restart the worker after a failure.

| Configuration | Purpose |
| --- | --- |
| `INFER_DATABASE_URL`, `INFER_DATABASE_TOKEN` | Durable shared libSQL service for multiple hosts. The default local file uses SQLite WAL. |
| `INFER_PUBLIC_ORIGIN` | Exact public HTTPS origin behind the reverse proxy, including a non-default port. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Verified sender and provider credentials for optional email-code sign-in. Guest play uses neither. |
| `INFER_ARENA` | Set to `off` to pause future scheduling. The worker continues recovery of active jobs. |
| `INFER_MARKETS` | Set to `1` on the eligible web and worker processes to accept funded games. Default preview uses `0`. |
| `SOLANA_DEVNET_RPC` | Server-side Solana devnet RPC. Keep private RPC tokens server-side. |
| `INFER_BUILDER_KEYFILE` | Worker-only path to the funded devnet signing key. Restrict operating-system access. |
| `INFER_BUILDER_ADDRESS` | Optional public key for read-only scheduler pricing. Use the public address of the worker signer. The signing path rechecks the actual authority, collateral and budget. |
| `INFER_SEED_USDC`, `INFER_MAX_LEGS`, `INFER_DAILY_MARKETS` | Per-leg seed, maximum leg count and daily funded session cap. Defaults are 10, 18 and 1. |
| `INFER_ARENA_SIZE`, `INFER_IDENTITY_GROUPS` | An empty size rotates funded requests among eligible formats. A size from 2 to 5 pins funded requests to that division. The default is one winner group and one featured identity group. |
| `INFER_ACTIVE_BATTLES`, `INFER_ACTIVE_FUNDED` | Concurrent autonomous rooms (1–16) and funded jobs (0–16). The exhibition profile defaults to 2 rooms and 1 funded job. The continuous profile defaults to 8 of each, subject to division, group and treasury limits. Confirmed, journaled debits reduce outstanding reservations for continuous jobs. |
| `INFER_ART_REVIEW` | Set to 1 for local artwork comparisons. The approved sculptures are the default. Set `NEXT_PUBLIC_INFER_AGENT_ART=legacy` at build time for the original collection. |
| `INFER_LOCAL_REVIEW` | The isolated workstation preview uses `1` and a durable, one-use local operator request. Leave unset on hosted services for automatic scheduling. [Review operation](LIVE_REVIEW.md) |
| `INFER_ENGINEERING` | Engineering trade cohort. The dedicated test driver sets it for its own receipts. |

## Hosted configuration

When installing a new independent deployment, create an empty hosted libSQL database. Keep the worker stopped while you load the public archive. On the operator host set `INFER_DATABASE_URL` and `INFER_DATABASE_TOKEN` in the secret environment and run `node scripts/review-archive.mjs --restore`. This creates the schema and indexes and imports the three terminal fixtures. It does not import guest sessions, unrevealed matches, credentials or signed pending transactions. Verify the three public receipts and the duel's 2 + 10 legs before starting the worker. Rehearse the provider's snapshot restore into a separate database and compare the source and restored records before enabling spending. [Earlier two-fixture restore](review/restore-check.json) · [Three-fixture migration rehearsal](review/continuous-archive-restore.json)

For a production worker restart, reconnect to its existing database. For disaster recovery, stop all worker instances, restore the full provider snapshot into a separate target, and check the transaction journals, signed submissions, reservations and market addresses against finalized devnet state. Resume admissions only after reconciliation. A public archive contains terminal evidence only. It cannot restore an active funded obligation. The production web and worker share the same RPC and market-availability setting. The builder signing secret is mounted on the worker alone.

The root [Procfile](../Procfile) declares independent `web` and `worker` processes for platforms that consume this format. Select Node 24, use `npm ci` and `npm run build` as the build commands, and run one always-on worker against the same database as the web process. Next reads the host-provided `PORT`. On Vercel, use its Next.js build integration for the web app and run the worker on a separate persistent Node host. The archive import is a one-time operator command against the chosen database. It is safe to repeat. The deployed Arena has automatic funding-aware admissions enabled.

A deployment needs an HTTPS web host, shared durable database and a persistent Node worker or a durable scheduled invocation of `node scripts/worker.mjs --once` frequent enough for the game and protocol deadlines. Ephemeral serverless filesystems cannot hold the authoritative match database or builder key. Set the exact public origin, verify database backups, ensure the worker can read its signing secret, and check the heartbeat at `/api/live/discover`. The implementation blocks a local database on Vercel. The local review runs independently of a hosting account.

Read-only pricing is available with `node scripts/price-devnet.mjs <builder-public-key>`. This writes a new budget report, so retain the original evidence first. The worker verifies the current budget again before initializing. To pause new spend, disable new funded requests and keep the worker and its existing credentials running until in-flight jobs settle. A worker restart must reuse its database. Preserve the ignored job journal and engineering checkpoints. Existing signatures and accounts determine the next operation.

**Operations.** Read `operations.heartbeat`, `operations.schedule` and `operations.funding` from `/api/live/discover`. The arena reports a heartbeat older than 30 seconds as offline. The scheduler reports its cooldown, funding cap or in-flight match. Check the market’s stage and latest confirmed Explorer link before resuming a job. A discrepancy in the commitment or resolved side needs investigation. Keep its original database and signed journal. An exhibition uses the same five-round engine without allocating funds. Lease recovery, overlapping worker processes and real cooldown samples are in the [scheduler record](review/scheduling.json).

**Backups.** Use the database provider’s snapshot facility on a hosted instance or SQLite’s online backup API on a persistent volume. Copying just an active WAL database file can omit committed writes. Run `node scripts/check-backup.mjs` with Node 24 to rehearse a local full restore. It takes a consistent, read-only snapshot, restores it into a separate database, checks SQLite integrity and compares every row. The rehearsal removes its temporary copies and publishes only table names and the pass result. All 14 tables matched in the review database, including sessions, ledger entries and transaction journals. Keep hosted backups and the builder key in separately protected storage and rehearse recovery on the chosen host. [Local full restore](review/local-backup.json) · [Public judge archive](review/restore-check.json)

The app's portfolio connects Phantom, Solflare or an explicitly selected browser burner on devnet. The sponsor faucet issues mock collateral subject to cooldowns and availability. Use the official Solana devnet faucet for network fees when needed. Test funding and Practice IQ are separate. The browser burner requires its original browser storage for signing. [Solana faucet](https://faucet.solana.com/)
## Optional Helius Devnet RPC

In the production environment of both `infer-iq-l21k` and `infer-iq-arena-worker`, store the full Helius Devnet HTTPS endpoint in a Sensitive variable named `INFER_HELIUS_DEVNET_RPC`. Keep the public endpoint in `SOLANA_DEVNET_RPC`. Browser wallet RPC and WebSocket confirmations use public devnet. The private key for RPC access belongs only in the hosting provider's secret store.

Run `node scripts/helius-preflight.mjs` inside each candidate's server environment before promotion. This strict probe checks devnet genesis, program, collateral mint, clock freshness and finalized builder balances over Helius. The web production build also runs it when configured. Roll the existing worker onto the same database at a quiet boundary and reconcile pending signatures before admitting another funded job. Verify independent production heartbeat, a funded opening, a wallet-approved trade and a finalized settlement from their receipts.

Endpoint selection happens during the read-only chain check at the start of an operation. A provider outage triggers a 60-second public-devnet fallback before the next primary probe. A failure during a write returns to the existing transaction journal. Removing the Helius setting and rolling the projects back to the public configuration restores public-only service.

Use the dedicated key's Helius dashboard to track actual monthly credits and peak request rate across both deployments. Compare the seven-day burn rate with the remaining plan allowance and trial end date. RPC credits do not fund market accounts.
