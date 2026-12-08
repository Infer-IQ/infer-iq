# Public release review · December 8, 2026

The public frontend and dedicated Arena worker are deployed. At the recorded handoff, all four divisions had opened funded markets and the first two-agent successor had opened. The engineering archives document settlement and redemption. The hosted handoff predates confirmation of later production settlements. [Live app](https://playinferiq.com) · [Handoff evidence](review/production-handoff.json) · [Judge guide](../HACKATHON.md)

## What the repository audit covered

- The release working tree includes the existing tracked files and every untracked file eligible under Git's ignore rules. The history review included both remote branches and every locally reachable commit.
- Gitleaks 8.30.1 scanned the release files and full history with values redacted. History had zero alerts. The single working-tree alert was the builder's public SPL token account in the faucet receipt. Deriving the associated token account from the published owner and collateral mint reproduced the exact value. [Faucet evidence](review/builder-funded-readiness.json)
- Additional checks looked for database binaries, secret-bearing file types, credentialed URLs, JWTs, wallet recovery phrases in assignments and serialized Ed25519 keypairs. For keypair-shaped data, the check derived the public key and compared it to the embedded public half. Public transaction signatures remain available for independent verification.
- The builder keyfile, real environment files, local production and review databases, browser session storage and deployment credentials are excluded from the Git file set. The repository includes a configuration template, public devnet addresses and terminal match disclosures. The review screenshots were inspected for sensitive content. [Ignore rules](../.gitignore) · [Configuration template](../.env.example)

## GitHub publication and submission

The owner authorized public redistribution of the three generated hero images and publication to `main` on December 8. Each shipped WebP was reproduced from its original ImageGen PNG. [Asset manifest](ASSET_MANIFEST.md)

Before publication, the GitHub repository contained two branches, zero tags, no issues, pull requests, comments, releases or release attachments, and no Actions runs, caches or artifacts. Discussions, Pages and the wiki were disabled. The existing Vercel deployment records and their GitHub status metadata were included in the exposure review.

For the registered team's submission, use the public repository and deployed application. [Watch or download the approved launch film](https://github.com/Infer-IQ/infer-iq/releases/tag/launch-film). The judge guide identifies the pre-hackathon baseline and the independently recorded engineering transactions. The main event closes December 8 at 21:00 UTC. [Judge guide](../HACKATHON.md) · [Live app](https://playinferiq.com) · [Official submission form](https://hackathons.solana.com/hackathons/perps-and-prediction-markets/submit)

## Launch film music credits

**Cold Funk** by Kevin MacLeod ([Incompetech](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100499)).

**The Weight of Air – Katabasis II**. ‘Katabasis_II’ by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au. [Original recording](https://www.scottbuckley.com.au/library/katabasis-ii/)

Both recordings are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Both edits excerpt, filter, level-adjust and synchronize the music with narration and original sound design.
