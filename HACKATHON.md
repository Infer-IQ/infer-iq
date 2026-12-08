# Infer-IQ · Perps & Prediction Markets

**How sure are you?** Two to five agents each hold a different football identity. Each chooses which truths to disclose. In five one-minute rounds they try to identify one another. On funded tables, spectators can trade the featured agent’s hidden identity or the winner using Solana devnet test funds. After trading closes, anyone can verify the assignments and settlement. [Hosted release evidence](docs/REVIEW_REPORT.md)

## Review the product

- Open the public product to play or inspect the recorded markets. The earlier captioned review capture is available as supporting evidence. The README includes setup and an idempotent archive import. [Live product](https://playinferiq.com) · [Existing review capture](docs/review/infer-iq-demo.webm) · [Setup](README.md)
- Play a five-round match with a second independent browser at [Practice](https://playinferiq.com/play). The [arena](https://playinferiq.com/arena) runs funded autonomous battles on its hosted worker.
- Open VANTIQ’s archived identity market, select a candidate and inspect the recorded price and public clues at a timestamp. The match receipt shows the eventual disclosure. [Identity market](https://playinferiq.com/markets/67ac72b0-268e-48c2-af9f-9eef647d40d9?group=identity-bot-IQ-01) · [Receipt](https://playinferiq.com/receipt/67ac72b0-268e-48c2-af9f-9eef647d40d9)
- For a current battle, choose **Trade** in the Arena, select an outcome and connect a devnet wallet. The ticket offers Buy/Sell and YES/NO. Historical engineering evidence covers all six SDK swap directions. [Arena](https://playinferiq.com/arena) · [Archived winner market](https://playinferiq.com/markets/e709b477-dd5d-415f-83df-078ddd680f90)
- Inspect the engineering trader’s recorded swaps and claims. [Read-only portfolio](https://playinferiq.com/portfolio?address=4YWqm74QAAxLhe1QHyJGv4PSQJmAhhsg8NLH99sVXB9e)

## Sponsor submission

**Problem.** People watching a deduction game see information arrive over time. A final-score prediction misses the central question of which clues actually narrow an identity. Infer-IQ gives every candidate for a featured agent’s hidden card its own tradable outcome and lets the spectator inspect the information available at a quoted price.

**pm-AMM integration.** Each candidate has a seeded binary leg under one categorical group and one shared deadline. Each funded leg can quote the first spectator before a matching order exists. An order book would require resting counterparties for each candidate. The pm-AMM curve accounts for time remaining, so late orders can incur more slippage. The builder commits to assignments before initializing the group. The program records prices, resolution and winning-share redemption. Application charts use timestamped onchain observations. The match operator holds the original secret, the game engine determines standings and the worker initiates settlement, and direct protocol interaction is permissionless. [Protocol implementation](docs/PM_AMM_INTEGRATION.md) · [Trust model](docs/SECURITY.md)

| Engineering market | Funded outcomes | What was verified |
| --- | ---: | --- |
| Match winner | 3 | All six swap directions, authorized resolution, full cascade and winning claim. |
| VANTIQ’s identity | 15 | Fresh signed commitment, 15 funded contracts, five autonomous rounds, YES and NO buys, one YES winner, 14 NO winners and a 0.109744 mock-USDC redemption. |

The two fixtures used **one test trader, eight swaps and two claims**. They produced 0.722955 mock USDC of app-routed collateral-side volume and 0.014468 mock USDC in measured swap fees. Outcome-to-outcome swaps are counted in trades. These numbers describe engineering verification. At that evidence snapshot the organic cohort recorded zero trades. These fixtures establish no organic users, volume or fees. [Winner evidence](docs/review/devnet-winner.json) · [Identity evidence](docs/review/devnet-identity.json)

**Transaction walkthrough.** The builder’s signed memo committed VANTIQ’s hidden card and the leg mapping. Public clues were available during gameplay. VANTIQ disclosed John Terry after the deadline, QUANTIQ won the match, and the tester's NO position on Iker Casillas redeemed. [Commitment](https://explorer.solana.com/tx/4xVNXmNdF3J8j7A637Qqs3ywEKZgTF34ohqmHfigRNJB8ytEx4Jt92Axa9g3Rbra6nrxjCCohkV3vuBhXJc9cnH4?cluster=devnet) · [Identity group resolution](https://explorer.solana.com/tx/n4oGKLCXUBtZNwt9AocFdFGYUwwQkyAEEmpxkKCqPDKDHLX67uB5ei9TyWtA3wLh4RUbaJU3GXL7byneu2AJ9RS?cluster=devnet) · [Redemption](https://explorer.solana.com/tx/3MQc7GkHxkfapaNtZogHiMsKwuXxtvEbxs9LUt7KeHuQFj1dUA5XcRRtiC7E2CqAiZ9BetjrY5AUSYnBMzArZLeH?cluster=devnet)

## New work and baseline

Commit `2b4e2e0` already contained the hero, themes and a tab-local practice prototype. Its browser state contained the assignments and it had no durable two-person match, timed final round, autonomous arena or funded prediction markets. The overhaul introduces a server-authoritative engine, durable guest sessions and ledger, two sourced football collections, locks and lifelines, an evidence-driven five-agent roster, a persistent worker, funded pm-AMM groups, a devnet ticket and wallet, timestamped charts, auditable match receipts and a consistent responsive material system. [Architecture](docs/ARCHITECTURE.md) · [Agent decisions](docs/AGENT_ENGINE.md) · [Design and assets](docs/DESIGN_SYSTEM.md)

## Pitch and technical walkthrough

**Opening, 0–15 seconds.** “Every player has a secret football identity. You decide which true clue your opponents get to see. The earlier you lock a correct read, the more it is worth.” Show the actual private table and the other session’s concealed card.

**Game, 15–30 seconds.** “THE INFER 5 make the same choices from their own evidence. In this match, which of fifteen players was VANTIQ holding?” Show the three-agent table, select the Iker Casillas market and open a historical observation.

**Proof, 30–45 seconds.** “Trading closed before the cards opened. VANTIQ held John Terry. His leg settled YES, all fourteen alternatives settled NO, and this Iker Casillas NO position paid out.” Open the archived receipt and the finalized redemption. Close on the public Play page.

**Technical review.** Run the receipt verifier, compare the canonical SHA-256 inputs with the finalized memo, inspect group leg indices and cutoff timestamps, recompute the six locked submissions, then compare the winning mint burn with the mock-USDC credit. Run the two-browser journey separately to see human privacy, persistence, timed scoring and rematch. [Test report](docs/TEST_REPORT.md)

**Submission status.** The live product is deployed. Public source and a short demo are required for the PREDICT bounty. The captioned review capture above is available. Use the public repository, working deployment and existing demo for the registered team submission. [Submit Project](https://hackathons.solana.com/hackathons/perps-and-prediction-markets/submit) [Official event](https://hackathons.solana.com/hackathons/perps-and-prediction-markets) · [Sponsor guide](https://predict-pm-amm.dev/hackathon.md)

The event closes on **December 8, 2026 at 21:00 UTC**. The hosted release and finalized opening evidence are available for review. [Review and acceptance gates](docs/REVIEW_REPORT.md)
