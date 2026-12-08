# Predict pm-AMM on Solana devnet

On the public deployment each funded autonomous battle has its own winner and featured-agent identity groups. Opening checks verified 2 + 10, 3 + 15, 4 + 20 and 5 + 25 funded legs respectively. The engineering examples below retain their original match IDs and receipts. [Public markets](https://playinferiq.com/markets) · [Production opening evidence](review/production-live-verification.json)

Each outcome has an independent YES/NO pool. The group assigns a YES winner and settles the other binary markets to NO. A player can trade a specific football identity as new evidence arrives, even when another spectator has placed no order. Time-dependent liquidity suits a short event with a known close. It also makes execution near the deadline sensitive to time and size. Scheduled clues can move prices abruptly. The sum of independently quoted YES prices can differ from 100%.

The application pins `@pm-amm/sdk@0.2.0`, the devnet genesis hash, the executable program and its six-decimal mock collateral mint. A funding check simulates initialization and liquidity deposit and reads the current rent and fee debits. The quote uses the sponsor's accrual and swap math, a chain clock and an explicit minimum output. The official helper and its MIT notice are in `src/markets`. [Sponsor integration guide](https://predict-pm-amm.dev/hackathon.md) · [pm-AMM source](https://github.com/sparkfun-labs/pm-amm)

| Network object | Address |
| --- | --- |
| Program | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Mock USDC | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` |
| Engineering builder | `Hk9Q71GVHUkcXiPMGbBueGxUF8ycfcfFYwecbpRH8kAx` |
| Winner group | `C67LdsaAZTC9neVMibESvRfzcLCvPXV9wvHyVPfhgax5` |
| VANTIQ identity group | `AGQAzCyRnhTxBg8Z3htrM8TD8tPyemGbUVeQAPeAtFht` |

## Lifecycle

1. Shuffle a fixed candidate pool, assign unique hidden cards, and commit to the pool, assignments, seat order, tie order, outcome mapping and a 256-bit salt. The builder signs a memo containing the match ID, commitment, address-manifest digest and deadline.
2. Initialize group headers. Initialize each binary leg, deposit seed collateral and attach it to the correct group index in the same transaction. Read the actual accounts before opening the application ticket. All legs share one deadline.
3. The app enables quotes after verifying the headers, collateral and liquidity of every leg against the match. At least six minutes must remain for an ordinary exhibition and twenty for the local review. The final five minutes contain the five one-minute rounds. The program fixes its closing time at initialization. Direct protocol access is possible as soon as an individual leg exists.
4. The worker samples account data and records prices and effective liquidity. The market chart associates observations with the clues already public at that time. Wallets can buy or sell either side or exchange YES and NO directly. The protocol charges 2% on collateral swaps, with zero swap fees on direct outcome swaps.
5. After the confirmed chain clock reaches the deadline, verify the published memo and recompute the committed fields. Release the salt, assignments, locked submissions and standings for new matches. The authorized builder resolves the group, then the worker settles every leg and reads the results back. A claim burns outcome tokens and pays one mock USDC per winning share. Cancellation settles initialized legs to NO under the program's rules.

## Cost and recovery

At the identity run's sampled fees one group cost **3,393,700 lamports** and each funded leg **27,799,525 lamports**. The memo and each settlement transaction cost 5,000 lamports. One 15-outcome identity group cost **420,471,575 lamports** and seeded **150 mock USDC**. The builder’s actual SOL debit matched the budget. The ordinary three-seat configuration also includes the winner group, for a combined budget of **507,283,850 lamports** and **180 mock USDC** at the sampled rates. Trader fees and any new wallet token accounts are separate. Reprice before starting another event.

A persisted job owns its addresses, deadline and signatures. A signed transaction is journaled before broadcast. On restart the worker inspects the recorded signature and the actual account state. An uncertain transaction keeps its original bytes until expiry. A commitment mismatch holds settlement. Recover the same database and transaction journal after an interruption. Store the builder signer separately in the worker’s private secret settings.

The previously verified winner test covers all six directions. The identity run used the existing trader's collateral to buy both sides of one candidate before disclosure. One preflight exhausted the original swap compute limit. The signature expired without landing and the successful replacement used the same market. Its chosen candidate lost, so the NO shares paid **0.109744 mock USDC**. [Identity evidence](review/devnet-identity.json) · [Winner evidence](review/devnet-winner.json)

**Portfolio.** Token-account reads establish current holdings. Confirmed app fills supply weighted-average cost, proceeds, direct YES/NO exchanges and claims. A mismatch between indexed quantities and onchain holdings leaves cost basis unavailable. Two-sided burns use the winning-token debit for redemption and retire both remaining costs. Claim All refreshes holdings before signing, records each individual confirmation, and refreshes after a partial result. Each signature has its own Explorer link. A public-address view supports read-only review of the engineering wallet. [Settled portfolio](http://127.0.0.1:3120/portfolio?address=4YWqm74QAAxLhe1QHyJGv4PSQJmAhhsg8NLH99sVXB9e)

**Funding checkpoint.** On December 7 the finalized balance query at slot 530477689 returned 0.983951675 devnet SOL and 818.007235 mock USDC for the builder. It returned 0.007950000 SOL and 1.783557 mock USDC for the trader. The two archived fixtures are fully settled. Rechecking the positions and producing the review build require no further funding. [Public balance snapshot](review/balances.json)

Run this read-only verifier with Node 24. It reproduces the pool digest and standings, reads the signed finalized memo and all leg accounts, checks the entire recorded signature set, and reconciles the winning burn against the collateral payout.

```sh
node scripts/verify-receipt.mjs docs/review/devnet-identity.json
```
