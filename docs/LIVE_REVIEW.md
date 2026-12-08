# Local Phantom trading review

This is the historical December 7 operator walkthrough. Judges can inspect the same settled duel on the public deployment, including the labeled read-only replay. [Hosted winner market](https://playinferiq.com/markets/f7c07f28-d499-4925-b4d3-7ae8e0fc6b08?group=winner) · [Hosted identity market](https://playinferiq.com/markets/f7c07f28-d499-4925-b4d3-7ae8e0fc6b08?group=identity-bot-IQ-04) · [Public judge guide](../HACKATHON.md)

The approved two-agent review is settled on Solana Devnet. The local site uses the same Phantom origin and durable database. Inspect the settled books or play the labeled read-only replay with the original clues and timestamps. [Winner market](http://127.0.0.1:3142/markets/f7c07f28-d499-4925-b4d3-7ae8e0fc6b08?group=winner) · [Identity market](http://127.0.0.1:3142/markets/f7c07f28-d499-4925-b4d3-7ae8e0fc6b08?group=identity-bot-IQ-04) · [Progression replay](http://127.0.0.1:3142/markets/f7c07f28-d499-4925-b4d3-7ae8e0fc6b08?replay=1) · [Portfolio](http://127.0.0.1:3142/portfolio)

## Trader and funding

The dedicated Infer-IQ Phantom account is `7wsHjN7LQ2GMjDwHp6hZfJZRrPuAPAJAS22kWBxCnmHZ`. Its public address came from Phantom’s Solana Receive screen. The sponsor faucet funded it with **0.02 devnet SOL and 1,000 mock USDC**. The receipt finalized at slot **530548412**. The app displayed the same balances in read-only portfolio verification. At the sampled rent and fees, two first-time buys on different outcomes and two claims require up to **0.003037900 SOL** for four new outcome token accounts and four transaction fees, plus the chosen collateral. [Finalized faucet receipt](https://explorer.solana.com/tx/3oVvrgVscEFMv6UivQq1AuainMn7SABAK1xmjnnPqrzSkCTqx599MMvJBcA1KvUgpbpyfwRjagnpUeNT159s2ZFU?cluster=devnet) · [Public devnet portfolio](http://127.0.0.1:3142/portfolio?address=7wsHjN7LQ2GMjDwHp6hZfJZRrPuAPAJAS22kWBxCnmHZ)

The earlier port 3136 ran exhibitions with market creation disabled, zero funded slots and no configured signer. Its two imported market journals had both reached CLAIMABLE. Fresh devnet account reads and simulations succeeded with the engineering builder holding **0.983951675 SOL and 818.007235 mock USDC**. The builder is `Hk9Q71GVHUkcXiPMGbBueGxUF8ycfcfFYwecbpRH8kAx`. [Unsigned four-format prices](review/live-review-budgets.json)

| Agents | Winner + identity legs | Account rent, SOL | Extra metadata funding, SOL | All network fees, SOL | Total SOL | Mock USDC |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 2 + 10 | 0.100311700 | 0.240000000 | 0.000145000 | 0.340456700 | 120 |
| 3 | 3 + 15 | 0.147078850 | 0.360000000 | 0.000205000 | 0.507283850 | 180 |
| 4 | 4 + 20 | 0.193846000 | 0.480000000 | 0.000265000 | 0.674111000 | 240 |
| 5 | 5 + 25 | 0.240613150 | 0.600000000 | 0.000325000 | 0.840938150 | 300 |

Each group header occupies 1,188 bytes. Each leg creates a market, two outcome mints, a collateral vault, two metadata accounts and a liquidity position. The two metadata accounts each receive 0.01 SOL above their rent-exempt minimum. Each seeded leg uses 10 mock USDC. Network fees cover the commitment, both headers, all seeded legs, both resolutions and every leg settlement. Totals use unsigned simulations at slot 530543577, finalized account-creation instructions, and rent reads at slot 530552329. [Finalized header](https://explorer.solana.com/tx/QBKjkpkDLZKHJ3xW4hzzgYnFiWJC3WaGSEbM58Snxkf28HU1nRt2RktEzgF4JYUFnGFgW8yH7Gv6AaZQqfdYHBi?cluster=devnet) · [Finalized seeded leg](https://explorer.solana.com/tx/FsAgndWJNtkBQ6rFnWgEfXnHF3EZu5Lp4jrhe3mdjdYXihGyBVpr5vW4A7N1m2G5G8vFStTJDYzBBBmUSFpsHea?cluster=devnet)

The approved two-agent allocation was 0.340456700 devnet SOL and 120 mock USDC, with a separate 0.000100000 SOL recovery reserve. The table records the pre-opening estimate. Future operator decisions require a fresh balance and rent check. [Provisioning journal](review/duel-6D3E194BE2-provisioning.json)

## Completed interactive review

The owner approved Phantom’s connection to port 3142. The connected portfolio displayed the dedicated public address, 1,000 mock USDC, 0.02 devnet SOL and zero recorded positions. A separate read-only status check at devnet slot 530556561 confirmed both wallet balances, the twelve-leg budget and zero funding shortfall.

The signature check keeps its verified UTC time and a SHA-256 fingerprint in the current browser tab. Its receipt survives a balance refresh and page reload. Both the memo and a live trade use the same exact-message and signer checks. Each ticket explicitly requests zero priority fees. The signed memo is discarded.

At **19:44:47 UTC on December 7**, the connected Chrome portfolio verified the fresh Phantom signature. Its fingerprint began `c55e7ac5ab10c8be` and remained visible after a full reload. The trader’s latest finalized activity was still the original faucet transfer when checked at slot 530571844. The two-agent fixture was held until the owner initiated it. [Preflight wallet and hold evidence](review/live-review-gates.json)

**VELIQ versus VANTIQ, fixture `6D3E194BE2`.** Both market groups opened at 19:52:44 UTC on December 7 with a shared on-chain deadline of 20:21:08 UTC. All 15 provisioning transactions finalized. Each of the 12 outcomes received 10 mock USDC, and both trading tickets passed an unsigned one-mock-USDC buy simulation. [Battle](http://127.0.0.1:3142/watch/6D3E194BE2) · [Winner market](http://127.0.0.1:3142/markets/f7c07f28-d499-4925-b4d3-7ae8e0fc6b08?group=winner) · [VELIQ identity market](http://127.0.0.1:3142/markets/f7c07f28-d499-4925-b4d3-7ae8e0fc6b08?group=identity-bot-IQ-04) · [Finalized receipts](review/duel-6D3E194BE2-provisioning.json) · [Opening quotes](review/duel-6D3E194BE2-opening-quotes.json)

The original review opened at 19:52:44 UTC. Six public clues were recorded across rounds 1, 2 and 4. Trading closed at 20:21:08 UTC. VELIQ won and held Paul Scholes. The first settlement transaction landed at 20:21:13 UTC and the last at 20:22:33 UTC. The local journal matches all 29 finalized signatures. [Settlement evidence](review/duel-6D3E194BE2-settlement.json)

For a funded open book, choose the market type and participant. An identity book also requires a candidate. Choose **Buy** or **Sell**, choose **YES** or **NO**, then enter mock USDC or shares. **Review** shows the executable quote, fees, minimum received and expiry. **Confirm** requests wallet approval. A pending transaction exposes its recovery action. After verified settlement, a wallet with winning shares can claim from the ticket or Portfolio. The settled fixture and its replay cannot accept new orders. [Controlled interaction checks](review/order-ticket-browser.json)

## Operation and production

The review uses the durable local database `.infer-iq/live-review/rooms.db`. Keep the database and its transaction journals together, including after the duel. The existing format-review and archive databases remain intact. The local worker starts with `node scripts/review-market.mjs --worker`; starting it alone only runs exhibitions or recovers the already-authorized match. The worker reprices immediately before allocation and simulates each new review transaction against the approved aggregate ceiling.

For a hosted devnet release, configure shared durable libSQL storage and a database token, the exact public HTTPS origin, and a Solana devnet RPC. On the worker mount the devnet builder signer and set its public address. Set `INFER_ARENA=on`, `INFER_MARKETS=1`, `INFER_IDENTITY_GROUPS=1`, and explicit daily and simultaneous funding caps. Set `INFER_MAX_LEGS=30` to admit all four formats. Leave `INFER_ARENA_SIZE` and `INFER_LOCAL_REVIEW` unset. The scheduler rotates among affordable formats, reserves preflight budgets and keeps other divisions playing as exhibitions. [Operator configuration](DEPLOYMENT.md)

Once publication is approved, build with Node 24, `npm ci` and `npm run build`. Run `npm start` for the web process and `npm run worker` under an always-on supervisor pointed at the same database. Restore verified archives as needed, verify database backup recovery, and check worker heartbeat, public-origin multiplayer and market discovery over HTTPS. Optional email sign-in needs a configured sender. Resolve the inherited hero-art rights before wider publication. [Deployment and recovery](DEPLOYMENT.md) · [Release boundaries](KNOWN_LIMITATIONS.md)

The previous winner and identity fixtures provide signed evidence for the pm-AMM programme, six swap directions, settlement and redemption. The four-format simulations and local tests do not constitute new signed market evidence. The owner’s two-agent run will produce its own market addresses, swaps and receipts after readiness. [Winner evidence](review/devnet-winner.json) · [Identity evidence](review/devnet-identity.json) · [Clue sources](FOOTBALL_CLUES.md) · [Browser checks](review/live-review-browser.json)

The local release tests cover all four battle formats, private clue selection, funding caps, operator readiness, exact-message preflight and claim recovery. Portfolio refresh follows unsettled positions until the worker verifies the whole book and the leg’s winning side. The test run sampled 57,960 clue options. Decades accounted for 584 of 27,720 player options and 1,621 of 30,240 club options. [Release gates](review/live-review-gates.json) · [Unsigned devnet order checks](review/live-review-ticket-check.json)
