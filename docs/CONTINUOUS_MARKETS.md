# Four-division operating budget

At the pre-activation funding check, the builder held **10.643494975 devnet SOL and 1,698.007235 mock USDC**. Unsigned pricing at slot 530628771 covered the first four funded battles and four successors at 10 mock USDC per leg. The tables use that historical balance. Later openings and the subsequent faucet credit are documented separately. [Pricing snapshot](review/builder-funded-readiness.json) · [Hosted release](review/production-handoff.json) · [Subsequent faucet receipt](review/production-faucet-receipt.json)

Before the top-up the builder held 0.643494975 SOL and 698.007235 mock USDC at finalized slot 530623550. The worker prices each transaction from the payer’s balance before and after execution in a single simulated bank. This prevents a concurrent room’s payment or a faucet deposit from distorting the spending limit. An unsigned devnet memo simulation at slot 530613767 reported a 5,000-lamport debit without charging the builder. [Pre-funding treasury check](review/continuous-preview.json) · [Solana simulation response fields](https://solana.com/developers/docs/rpc/http/simulatetransaction)

## One match per division

| Division | Winner + identity legs | Account rent SOL | Additional metadata SOL | Network fees through settlement SOL | Lifecycle SOL | Mock USDC |
|---|---:|---:|---:|---:|---:|---:|
| 2 agents | 2 + 10 | 0.100311700 | 0.240000000 | 0.000145000 | 0.340456700 | 120 |
| 3 agents | 3 + 15 | 0.147078850 | 0.360000000 | 0.000205000 | 0.507283850 | 180 |
| 4 agents | 4 + 20 | 0.193846000 | 0.480000000 | 0.000265000 | 0.674111000 | 240 |
| 5 agents | 5 + 25 | 0.240613150 | 0.600000000 | 0.000325000 | 0.840938150 | 300 |
| **All four** | **14 + 70** | **0.681849700** | **1.680000000** | **0.000940000** | **2.362789700** | **840** |

Each four-division cycle creates eight group headers and 84 funded binary legs. The 188 transaction fees comprise four memo commitments, 92 provisioning transactions and 92 settlement transactions. Creation costs 2.362329700 SOL. Settlement needs another 0.000460000 SOL. An independent set of four successor matches costs the same. Holding both sets costs **4.736379400 SOL and 1,681 mock USDC** including reserves.

## Eight-day judging budget

The reference configuration schedules one new match per division per hour. This cadence is a planning choice. All games retain five one-minute rounds, and trading closes on the immutable program deadline. A successor enters preparation 15 minutes before its predecessor closes. Divisions start 15 minutes apart. Allow at least 45 minutes plus the last division's provisioning time for the first four books to open. A missed readiness deadline causes a hold or cancellation. The system requires at least 20 minutes of remaining tradable time before announcing a funded match.

The rolling column counts replacement cycles. The prefunded columns include a complete additional four-match cycle to cover startup, overlap and the closing boundary. They include 0.000100000 SOL contingency per match, a single 0.010000000 SOL treasury floor and 1 mock USDC for executable buy checks. These are gross requirements with zero credit for future LP proceeds. The eight days are the owner's safety horizon. The organizer has not specified precise judging hours. [Original operating-cost model](review/continuous-operating-budget.json) · [Current shortfalls](review/builder-funded-readiness.json) · [Event and judging](https://hackathons.solana.com/hackathons/perps-and-prediction-markets)

| Horizon | Replacement cycles | Rolling lifecycle SOL | Rolling seed mock USDC | Prefunded SOL incl. reserves | Prefunded mock USDC | Additional SOL needed | Additional mock USDC needed |
|---|---:|---:|---:|---:|---:|---:|---:|
| Startup | 0 | — | — | 2.373189700 | 841 | 0.000000000 | 0 |
| 24 hours | 24 | 56.706952800 | 20,160 | 59.089742500 | 21,001 | 48.446247525 | 19,302.992765 |
| 72 hours | 72 | 170.120858400 | 60,480 | 172.522848100 | 61,321 | 161.879353125 | 59,622.992765 |
| 7 days | 168 | 396.948669600 | 141,120 | 399.389059300 | 141,961 | 388.745564325 | 140,262.992765 |
| **8 days** | **192** | **453.655622400** | **161,280** | **456.105612100** | **162,121** | 445.462117125 | 160,422.992765 |

Approval for LP recycling adds one 5,000-lamport fee per funded leg to the reservation. For the hourly eight-day case this adds 0.081060000 SOL across 193 cycles. Total SOL becomes **456.186672100**, with a **445.543177125 SOL** shortfall. This assumes the sampled base fee. The worker reprices admissions and reserves the recovery fee before signing.

## Alternatives requiring approval

| Successions over 192 hours | Prefunded cycles | Required SOL | Mock USDC, gross | Additional SOL | Additional mock USDC |
|---|---:|---:|---:|---:|---:|
| One match per division per day | 9 | 21.278707300 | 7,561 | 10.635212325 | 5,862.992765 |
| One match per division for the eight-day window and one successor | 2 | 4.736379400 | 1,681 | 0.000000000 | 0 |

Unsigned devnet checks accepted the daily and eight-day deadlines, including the 900-second preparation overlap. At both deadlines, a 25-leg header simulated at 0.003393700 SOL and a single 4%-opening-price leg seeded with 10 mock USDC simulated at 0.027799525 SOL. These checks cover initialization. Sustained liquidity and hosted uptime throughout either window still need operational evidence. [Long-window program checks](review/continuous-trading-windows.json)

**Daily succession** gives judges four open books with new outcomes each day at substantially lower cost. Each division reveals clues during the final five minutes of its trading window. Most visits therefore see pre-match trading. **One long window per division** is the cheapest four-book alternative shown; it has only one set of gameplay reveals per division across the judging period. Daily and eight-day windows require explicit approval because they change the trading experience. Keep the 900-second cold-start stagger for either alternative. The funded builder can cover two complete sets across the four divisions. After both sets and reserves, 5.907115575 SOL and 17.007235 mock USDC remain. Further cycles need replenishment or finalized collateral recovery.

## Liquidity, claims and rent

With `INFER_RECYCLE_SETTLED_LP=1`, the production worker also adopts previously
settled continuous Arena jobs under their existing room lease. Each job keeps
its original markets and journal. The worker prices a bounded fee allowance,
simulates each eligible builder redemption and waits for finalized signatures.
Only reconciled wallet balances count toward subsequent admissions. Engineering
archives are excluded. Active matches take scheduling priority over recovery.

The optional worker-only `INFER_AUTO_BUILDER_FAUCET=1` requests builder funds
from the official PREDICT faucet below 301 mock USDC. A database reservation
prevents concurrent requests. Successful requests are spaced at least six hours
apart; explicit rate limits and disabled deployments defer another request at
least a day. An ambiguous response or interrupted request holds further claims
for reconciliation. Faucet availability and outstanding LP proceeds are never
credited to the funding budget in advance.

The 12 settled legs of fixture `6D3E194BE2` returned a combined **119.999990 mock USDC** in unsigned simulations. The two official instructions mint the builder's accrued YES/NO entitlements and burn winning tokens for collateral. Aggregate estimated transaction fees were **0.000060000 SOL**. The builder held zero winning tokens before each simulation. The simulated post-claim vaults covered the remaining winning-token supply. Builder LP accounts retained **702,975 lamports apiece**. Newly created builder outcome token accounts had zero rent remaining after claim. Nothing was broadcast. Balances and all historical signatures are unchanged by simulation. [Per-leg account deltas](review/continuous-market-simulations.json)

An additional finalized read of the 18 previously traded winner/identity archive legs found zero external winning-token supply remaining. The archives therefore cannot demonstrate recovery while another winner still holds tokens on-chain. The program burns only the signer's tokens. The new worker additionally simulates the exact redemption, checks the builder gain against the vault debit, verifies collateral coverage for the remaining winning supply, and skips builder accounts holding pre-existing outcome tokens. Local tests include outside winners, equality at exact coverage, and refusal on a one-unit deficit. Recovery is conditional on price movements, LP ownership and solvency. It can return less than the original seed. [External-holder inspection](review/continuous-lp-claims.json) · [Official pm-AMM instruction reference](https://github.com/sparkfun-labs/pm-amm/blob/main/doc/api-reference.md)

Before resolution, withdrawing all raw LP shares can close the LP position and return its rent. It yields outcome tokens and reduces active market depth. The continuous worker uses only the post-resolution path. Matched YES/NO pairs may also be redeemed one-for-one, and the owner can close empty eligible SPL token accounts. The pinned program exposes no general close instruction for settled market PDAs, group headers, outcome mints, program vaults or metadata accounts. The budget assigns zero reusable SOL to those accounts. The simulation measured the builder LP rent staying in place after post-resolution recovery. No unrestricted collateral sweep or user-wallet action is part of the worker.

With perfect collateral recycling, 1,681 mock USDC provides enough gross working inventory for two complete sets and the readiness probe. That is an overlap allowance, **not a guaranteed eight-day collateral requirement**. Unequal trades, claims, delays and rounding can require additional top-ups. Only wallet balances confirmed at both recent and finalized commitment enter the next reservation. The funded builder covers the first two sets without LP recovery. The archived duel has no recycling authorization.

## Depth at the current seed

The following numbers use decoded accounts from unsigned market initialization and deposit simulations. The official fee-inclusive quote function ran against those accounts. The limit is the largest input on a 0.001 mock-USDC grid with at most 5% fewer shares than the opening marginal price would imply. They describe the initial book. These are depth estimates, and buyers still need a fresh executable quote.

| Outcome probability | Seed per leg | 1 mock USDC buy YES, shares below spot | Max YES buy at 5% | Max NO buy at 5% |
|---|---:|---:|---:|---:|
| 1 in 2 | 10 | 4.879% | 1.044 | 1.044 |
| 1 in 2 | 5 | 7.444% | 0.522 | 0.522 |
| 1 in 2 | 2 | 13.730% | 0.208 | 0.208 |
| 1 in 25 | 10 | 72.319% | 0.006 | 9.486 |
| 1 in 25 | 5 | 81.035% | 0.003 | 4.743 |
| 1 in 25 | 2 | 88.673% | 0.001 | 1.897 |

As expiry approaches, effective liquidity decays. With 10% of a 25-outcome window remaining and a seed of 10, a 1 mock-USDC YES order received about 85.35% fewer shares than the marginal price implied. Keep the approved seed. Reducing it saves collateral and worsens execution, particularly on low-probability YES outcomes. SOL rent and metadata, the dominant costs, stay essentially the same. [All quote scenarios](review/continuous-market-simulations.json)

## Production configuration and operator actions

The public Next.js app and separate supervised Vercel Node 24 daemon share one Turso database. The worker runs independently of visitor traffic. The December 8 production handoff records its region, heartbeat and funded openings. [Deployment configuration](DEPLOYMENT.md) · [Hosted verification](review/production-handoff.json)

At the configured 15-second sampling interval, 84 continuously open legs over 192 hours would yield about 3.87 million price observations before successor overlap, indexes or game traffic. Provider usage, backup restoration and long-duration capacity need separate operational verification.

1. Use the current Solana devnet endpoint on both hosts. Replenish the devnet builder's SOL and PREDICT mock USDC as subsequent cycles use the funded allocation. The scheduler counts confirmed recoveries only. [pm-AMM faucet terms](https://predict-pm-amm.dev/hackathon.md) · [Solana devnet faucet](https://faucet.solana.com/)
2. Connect both hosts to the same durable libSQL database. Set `INFER_PUBLIC_ORIGIN=https://playinferiq.com` and `SOLANA_DEVNET_RPC=https://api.devnet.solana.com`. Set the builder signer and its expected public address on the private worker. The production hosting instructions cover the database variables and worker secret. Use the same durable database for restarts, status and release commands. Preserve public archives and use a provider-supported consistent backup/restore. [Production hosting](DEPLOYMENT.md)
3. Following authorization, configure the worker from the table below. Leave `INFER_LOCAL_REVIEW` and `INFER_ARENA_SIZE` unset on the production worker. Use the actual judging cutoff or an explicit approved UTC cutoff. A cutoff stops new admissions and allows outstanding obligations to finish. Budget for successors already admitted by the cutoff.

| Worker settings | Reference hourly profile |
|---|---|
| Mode and scheduling | `INFER_MARKET_MODE=continuous`, `INFER_ARENA=on`, `INFER_MARKETS=1` |
| Formats | `INFER_ACTIVE_BATTLES=8`, `INFER_ACTIVE_PER_DIVISION=2`, `INFER_ACTIVE_FUNDED=8`, `INFER_FUNDED_GROUP_LIMIT=16` |
| Outcomes | `INFER_IDENTITY_GROUPS=1`, `INFER_MAX_LEGS=30`, `INFER_SEED_USDC=10` |
| Timing | `INFER_DIVISION_CADENCE_SECONDS=3600`, `INFER_DIVISION_STAGGER_SECONDS=900`, `INFER_SUCCESSOR_LEAD_SECONDS=900`, `INFER_MIN_TRADING_SECONDS=1200` |
| Spending | `INFER_DAILY_MARKETS=100`, `INFER_MIN_BUILDER_LAMPORTS=10000000`, `INFER_MATCH_RECOVERY_LAMPORTS=100000` |
| Rolling authorization | Defaults to zero. An hourly deployment allowance covering up to 25 full cycles is `INFER_ROLLING_LAMPORT_CAP=59100000000`, `INFER_ROLLING_MOCK_USDC_CAP=21000`. For daily succession, cap two waves at 4,730,000,000 lamports, 1,680 mock USDC and eight matches. |
| Recovery and stop | `INFER_TX_MAX_ATTEMPTS=3`, `INFER_RECYCLE_SETTLED_LP=0` until separately authorized, `INFER_LAST_MARKET_ADMISSION_UTC=<approved ISO timestamp ending in Z>` |

For an approved daily schedule, set `INFER_DIVISION_CADENCE_SECONDS=86400`, `INFER_DAILY_MARKETS=8`, `INFER_ROLLING_LAMPORT_CAP=4730000000` and `INFER_ROLLING_MOCK_USDC_CAP=1680`. An approved one-window schedule uses `INFER_DIVISION_CADENCE_SECONDS=691200`. Use the same 900-second stagger, seed and minimum-window checks. Set the web service’s `INFER_MARKETS=1` when funded operations are enabled on the worker so discovery reflects the deployment configuration.

4. Run the lockfile install and the production web build on the chosen hosts. Start the worker with `npm run worker`. Its database transaction serializes division rotation and budget reservations across instances. Per-room expiring leases are fenced before journal or state changes. The worker persists the signed bytes before broadcast, checks the saved signature before retry, caps new signatures and rebroadcasts, and reconciles expired attempts. Unresolved signed preparations past the opening cutoff are reconciled without sending new funding. Separate rooms can progress while earlier signatures await confirmation. The worker verifies all group memberships, seed accounts and both quote directions, simulates a buy in each group, checks the memo and clock, then opens both groups together. Settlement rechecks the result commitment and the finalized group and leg state before claims. Permissionless external cranks can settle a leg. Only a locally journaled signature is presented as a local transaction receipt.
5. From the worker host, use `npm run market:ops -- status` with its database credentials. Monitor heartbeat age, retry holds, real trading availability by division, RPC errors, treasury and remaining window. Use `npm run market:ops -- pause` to stop admissions and drain existing jobs, and `npm run market:ops -- resume` to allow new reservations within the caps. For a repeatedly failed instruction, reconcile its on-chain accounts and transaction journal, then use `npm run market:ops -- release <match-id>` to grant a new bounded attempt cycle. This control has no public HTTP endpoint. A shared private database, host-level process restarts and provider alerts are operational dependencies.

   The status command’s `admissions` field reports the database pause and configured cutoff. Funded operation also requires the worker’s funded slots, rolling caps, signer, spendable balances and ready books. On the local review, funded slots are zero and the consumed manual request still points to the settled duel.
6. For independently authorized new Arena jobs, `INFER_RECYCLE_SETTLED_LP=1` reserves a separate fee per leg. User claims open at finalized group settlement. The worker subsequently signs at most one atomic LP redemption per eligible leg, journals it before broadcast, and waits for finality. Archived jobs retain their original authorization. LP proceeds are never projected into a future spendable balance. The previous duel's 5-second first settlement and 85-second final settlement are historical measurements. Cross-room concurrency, nonblocking signature checks and prompt settlement advance remove avoidable waits. Same-group transactions remain serialized to protect writable accounts. New live timing and 192-hour uptime have not been measured.
