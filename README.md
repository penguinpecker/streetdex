# StreetDex

**Live Web App**: [https://streetdex.pages.dev](https://streetdex.pages.dev)  
**Android APK**: [v1.0.0 Release](https://github.com/penguinpecker/streetdex/releases/tag/v1.0.0) · Branch: [`android-apk`](https://github.com/penguinpecker/streetdex/tree/android-apk)

StreetDex turns real-world car spotting into a high-speed collectible card game, live collector marketplace, and head-to-head card battle arena — powered by **MagicBlock Ephemeral Rollups**, **MagicBlock VRF**, and **Solana Devnet**.

Spot real cars with your camera, collect rare 3D holographic car cards as on-chain SPL tokens, trade on the P2P & Dealer Marketplace with **0 SOL gas**, and settle 3-round **Card Battles** with verifiable **MagicBlock VRF** randomness and instant **MagicBlock ER** payouts.

---

## App Preview

| Garage & 3D Collector Cards | Marketplace (Dealer & P2P) | Card Battle Arena | Live On-Chain Activity |
| :---: | :---: | :---: | :---: |
| ![Garage](docs/screenshots/garage.png) | ![Marketplace](docs/screenshots/marketplace.png) | ![Battle Arena](docs/screenshots/battle-arena.png) | ![On-Chain Activity](docs/screenshots/onchain-txns.png) |

---

## Core Features

- **IRL Car Spotting**: Capture or upload a real car photo to identify the model and claim the corresponding collectible car card SPL token on MagicBlock ER.
- **3D Holographic Cards & 360° Studio**: Flip interactive foil collector cards and rotate full 3D car studio views across all 7 Series 01 models (*Bugatti Bolide, Ford GT40 Mk II, Ferrari 599 GTO, BMW X6 M Competition, Lancia 037 Stradale, BMW M4 Competition, Dodge Challenger R/T*).
- **Marketplace (Dealer & P2P)**: List owned car editions for other collectors or sell instantly for 80% liquidity. Every P2P purchase executes as a **single atomic 2-instruction SPL swap** (DX payment + car edition transfer) on MagicBlock ER with **0 SOL fee**.
- **Card Battle Arena (MagicBlock VRF + ER)**: Select a car card from your garage, challenge a rival collector's card, stake DX, play 3 tactical stat rounds with class matchups and signature moves, conclude the match with **MagicBlock VRF** verifiable randomness, and settle the DX payout gaslessly on **MagicBlock ER**.
- **On-Chain Activity & Transaction Receipts**: Dedicated **Txns** tab showing live MagicBlock ER & Solana Devnet slots, RPC latency, SPL token balances, verified smart contracts, and an in-app receipt inspector with decoded instructions, accounts, fees, compute units, and logs.
- **Privy & Solana Seeker Wallet Auth**: Email, Google, and embedded Solana wallets via Privy alongside native **Solana Seeker Mobile Wallet Adapter (MWA 2.0)** support on Android and browser Solana wallets on web.

---

## Architecture & On-Chain Flow

### System Architecture

```mermaid
flowchart TB
    subgraph Client["StreetDex Clients (Web: streetdex.pages.dev · Android Seeker APK)"]
        Auth["Privy Auth & Solana Seeker MWA 2.0"]
        UI["Garage · 3D Studio · Marketplace"]
        Arena["Card Battle Arena"]
        TxTab["On-Chain Activity & Receipt Inspector"]
        Scanner["Camera / Photo Scanner"]
    end

    subgraph Cloud["Cloudflare Edge (Pages Functions + D1 + Workers AI)"]
        API["API Layer (/api/state, /action, /scan, /chain, /tx, /verify)"]
        D1["Cloudflare D1 SQLite Database (streetdex-db)"]
        AI["Workers AI Vision Classifier"]
        SDK["@magicblock-labs/ephemeral-rollups-sdk + @solana/web3.js"]
    end

    subgraph Devnet["Solana Devnet L1"]
        Mints["8 SPL Token Mints (DX + 7 Car Editions)"]
        Delegation["MagicBlock Delegation Program"]
        ESPL["MagicBlock E-SPL Program"]
        VRF["MagicBlock VRF Oracle + StreetDex VRF Arena"]
    end

    subgraph Rollup["MagicBlock Ephemeral Rollup (devnet-as.magicblock.app)"]
        Validator["MagicBlock Asia Devnet Validator"]
        ERState["24 Delegated Ephemeral ATAs · 0 SOL Gas · Sub-sec Finality"]
    end

    Auth --> UI & Arena & TxTab
    UI & Arena & TxTab <--> API
    Scanner --> API --> AI
    API <--> D1
    API --> SDK
    SDK -- "Mint, Issue & Delegate (L1)" --> Mints & ESPL --> Delegation
    Delegation -. "Delegates 24 ATAs" .-> Validator
    SDK -- "VRF Battle Finish Request & Callback (L1)" --> VRF
    SDK -- "Trades, Spots, Rewards & Battle Payouts (0 SOL)" --> Validator --> ERState
    TxTab -. "Live Slots, Receipts & Verification" .-> Devnet & Rollup
```

### Trade & VRF Battle Settlement Flow

```mermaid
sequenceDiagram
    autonumber
    participant User as StreetDex App
    participant Edge as Cloudflare Pages API + D1
    participant L1 as Solana Devnet + MagicBlock VRF
    participant ER as MagicBlock Ephemeral Rollup

    Note over Edge,L1: L1 Anchor & Delegation
    Edge->>L1: 8 SPL Mints (DX + 7 Cars) & 24 Delegated Ephemeral ATAs
    L1-->>ER: Authority delegated to Validator MAS1Dt9q…Czk57

    Note over User,ER: Card Battle Arena (MagicBlock VRF + ER)
    User->>Edge: POST /api/action (3-Round Battle + DX Stake)
    Edge->>L1: Request verifiable randomness via StreetDex VRF Arena -> MagicBlock VRF Oracle
    L1-->>Edge: VRF Oracle Callback (32-byte randomness + decisive Nitro Finish bonus)
    Edge->>ER: transferSpl() — Winner receives DX wager (0 SOL fee)
    ER-->>Edge: Finalized in sub-second latency
    Edge-->>User: Battle result + VRF proof + MagicBlock ER receipt
```

---

## Verified Smart Contracts & On-Chain Addresses

All core Solana & MagicBlock programs used by StreetDex are verified on-chain via `solana-verify` against OtterSec (`verify.osec.io`):

| Program | Program ID | Status | Devnet On-Chain SHA-256 | Explorer |
|---|---|---|---|---|
| **MagicBlock Ephemeral SPL** | `SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2` | Verified (OtterSec) | `3c5e742181de6a286b1c683821ff7667b86eeaa91eb7b2dfb6e8a51f3251e9a9` | [View](https://explorer.solana.com/address/SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2?cluster=devnet) |
| **MagicBlock Delegation** | `DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh` | Verified (OtterSec) | `8d11cc3d058ce53a6647b3c9ed2b93d3353964a0a08ff9c829918de2b8ff0d51` | [View](https://explorer.solana.com/address/DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh?cluster=devnet) |
| **MagicBlock VRF** | `Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz` | Verified (OtterSec) | `5d0e62aae56fc56d1e4572f2ec012b5709b1368e3029a1dd1dbe13b6566dd984` | [View](https://explorer.solana.com/address/Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz?cluster=devnet) |
| **StreetDex VRF Arena** | `dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7` | Deployed on Devnet | `e37b54e0d6586aa05f2f15d6020ad7b75c80aabb08ee4bcf1ed0c6585d4264b8` | [View](https://explorer.solana.com/address/dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7?cluster=devnet) |
| **Solana SPL Token** | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` | Verified · Frozen | `435df1e70f1ca6258eb01a4507701688c7f1a22656e3e4ef361db473bf478075` | [View](https://explorer.solana.com/address/TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA?cluster=devnet) |
| **Associated Token Account** | `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` | Immutable BPF Core | `BPFLoader2` | [View](https://explorer.solana.com/address/ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL?cluster=devnet) |

### Deployed Devnet SPL Mints (8 Active · 24/24 Delegated to MagicBlock ER)

- **MagicBlock ER Endpoint**: `https://devnet-as.magicblock.app`
- **MagicBlock Validator**: [`MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57`](https://explorer.solana.com/address/MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57?cluster=devnet)
- **MagicBlock VRF Queue**: [`Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh`](https://explorer.solana.com/address/Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh?cluster=devnet)

| Asset | Tier / Role | SPL Mint Address | Explorer |
|---|---|---|---|
| **DX Credit** | Currency SPL | `5a4CFPDDXTtAswWjE5wafBVUrHJRarBWGMrz2TSTTBPy` | [View Mint](https://explorer.solana.com/address/5a4CFPDDXTtAswWjE5wafBVUrHJRarBWGMrz2TSTTBPy?cluster=devnet) |
| **Bugatti Bolide (2024)** | Mythic · Track | `BnoyiGgwSwS2TatK5Vf9k5qPvAuSAi1CpLChgS2NvC42` | [View Mint](https://explorer.solana.com/address/BnoyiGgwSwS2TatK5Vf9k5qPvAuSAi1CpLChgS2NvC42?cluster=devnet) |
| **Ford GT40 Mk II (1966)** | Legendary · Le Mans | `HrRZ43SUJRLHt7AXBFKJ1Cjs9Q5suYb7dpJgYkzUibnk` | [View Mint](https://explorer.solana.com/address/HrRZ43SUJRLHt7AXBFKJ1Cjs9Q5suYb7dpJgYkzUibnk?cluster=devnet) |
| **Ferrari 599 GTO (2010)** | Legendary · Grand tourer | `8zh7UgDCFGZUinXaceatyWcK4S5F36jDm4D9vQ2r5LU2` | [View Mint](https://explorer.solana.com/address/8zh7UgDCFGZUinXaceatyWcK4S5F36jDm4D9vQ2r5LU2?cluster=devnet) |
| **BMW X6 M Competition (2020)** | Epic · SUV | `372hU84eeMatd3n2CUpLVX8pu2PM8rR6iCTu92vbuWWb` | [View Mint](https://explorer.solana.com/address/372hU84eeMatd3n2CUpLVX8pu2PM8rR6iCTu92vbuWWb?cluster=devnet) |
| **Lancia 037 Stradale (1982)** | Epic · Rally | `3V2VuqdKn227Sy8MduezhLBtyX2g7PEWJnyhDrRkambw` | [View Mint](https://explorer.solana.com/address/3V2VuqdKn227Sy8MduezhLBtyX2g7PEWJnyhDrRkambw?cluster=devnet) |
| **BMW M4 Competition (2021)** | Rare · Street | `5j2BwnPSstLGjX5FP3FQRXynMPtr4GCqy43sxswGnGc7` | [View Mint](https://explorer.solana.com/address/5j2BwnPSstLGjX5FP3FQRXynMPtr4GCqy43sxswGnGc7?cluster=devnet) |
| **Dodge Challenger R/T (2015)** | Rare · Muscle | `6UKYUFzJAZcxTFxRngNKfCRjhLAKt5aBPRm5tipqgMJq` | [View Mint](https://explorer.solana.com/address/6UKYUFzJAZcxTFxRngNKfCRjhLAKt5aBPRm5tipqgMJq?cluster=devnet) |

---

## How MagicBlock & Solana Devnet Work Together

| Layer | Responsibility |
|---|---|
| **Solana Devnet L1** | Canonical SPL token mints (`DX` + 7 car editions), collector ATAs, MagicBlock E-SPL delegations (`24/24`), and MagicBlock VRF verifiable randomness for Card Battle conclusions. |
| **MagicBlock Ephemeral Rollup** | Instant, **0 SOL gas** execution for every IRL spot claim, Marketplace trade (atomic 2-instruction P2P swap), goal payout, and Card Battle wager settlement. |
| **Cloudflare Pages + D1** | Global edge web frontend (`streetdex.pages.dev`), serverless API, persistent SQLite state (`streetdex-db`), and edge image recognition. |
