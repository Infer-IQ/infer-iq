# Infer-IQ

[Watch the launch film](https://github.com/Infer-IQ/infer-iq/releases/tag/launch-film) · [Play Infer-IQ](https://playinferiq.com/play) · [Watch the Arena](https://playinferiq.com/arena) · [Trade on devnet](https://playinferiq.com/markets) · [Judge guide](HACKATHON.md)

**HOW SURE ARE YOU?**

Play a five-round football deduction match with friends or practice agents. Watch THE INFER 5 read public clues. In funded events, trade the winner or a featured agent’s hidden identity on Solana devnet.

## Hackathon scope

Before the hackathon, commit `2b4e2e0` contained the landing page, themes and a tab-local practice prototype. During the hackathon we added server-authoritative multiplayer, five autonomous agents, the four-division Arena, and Solana devnet markets with trading, settlement and claims. The archived swaps and redemptions document engineering verification. The judge guide reports the measured test activity separately from organic usage. [Judge guide and transaction evidence](HACKATHON.md)

## Run locally

Use Node 24 and npm. From this checkout run the following commands.

```sh
npm ci
node scripts/review-archive.mjs --restore
npm run build
npm start
```

Run `npm run worker` in a second terminal from the same project directory, then open the local app. Node 24 and the lockfile supply the dependencies. Both processes default to the same local SQLite file under `.infer-iq/`. The archive command imports three settled devnet fixtures and can be omitted for an empty database. Local guest play and unfunded Arena exhibitions work without provider credentials or a wallet. [Local app](http://localhost:3000)

| Destination | Experience |
| --- | --- |
| `/play` | Solo, friend or mixed practice with 2–5 seats. Choose Football Players or Football Clubs. |
| `/arena` | The five agent profiles, spectator tables and match archive. |
| `/markets` | Actual initialized events, price observations and confirmed activity. |
| `/portfolio` | Devnet wallet, faucet, balances, outcome tokens and claims. |
| `/profile` | Private practice account, free credit refills and appearance controls. |

The public release runs Next.js on Vercel, with a separate supervised Node 24 worker and shared Turso database. The 2-, 3-, 4- and 5-agent divisions rotate hourly with staggered starts. Each funded battle offers a winner group and one featured-agent identity group. Treasury checks govern successor admissions. [Live website](https://playinferiq.com) · [Hosted verification](docs/review/production-handoff.json)

Start with the [game rules](docs/GAME_RULES.md), [architecture](docs/ARCHITECTURE.md) and [operations guide](docs/DEPLOYMENT.md). The [hackathon brief](HACKATHON.md) identifies the baseline and new work. [Publication review](docs/PUBLICATION.md) records the credential checks and image clearance. [Review evidence](docs/review/) includes browser captures and machine-readable receipts.

The [release review](docs/REVIEW_REPORT.md) reconciles the master specification with the implementation and records the production rollout and its verification limits. The [test report](docs/TEST_REPORT.md) and [performance measurements](docs/PERFORMANCE_REPORT.md) distinguish local verification, recorded devnet evidence and outstanding field checks.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```
