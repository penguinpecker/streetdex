# StreetDex — Spot Cars IRL, Collect 3D Cards, Play the Market & Battle on MagicBlock ER

> Built for **MagicBlock Hackathon V11 · Play the Market**  
> **Native Android APK + Solana Devnet L1 + MagicBlock Ephemeral Rollups + Local CLIP Vision**

StreetDex turns real-world car spotting into a high-speed collectible trading card game and collector marketplace — like **Pokémon cards for cars**, settled **gaslessly (0 SOL fee) in sub-second finality** on **MagicBlock Ephemeral Rollups** and anchored on **Solana Devnet**.

Spot real cars with your phone camera (processed locally via zero-shot CLIP ONNX — photos never leave your device), claim rare 3D holographic car edition **SPL tokens**, trade them on a live P2P & Dealer Market, and clash head-to-head in **3-Round Car Card Battles** with Pokémon-style class matchups, signature special moves, and instant on-chain DX wager settlement.

---

## Android App Preview (Running Live on Pixel 7 Emulator)

| Garage & 3D Collector Cards | Pokémon-Style Card Battle Arena | Live MagicBlock ER & Devnet Txns | 4/4 Verified Smart Contracts |
| :---: | :---: | :---: | :---: |
| ![Garage](docs/screenshots/garage.png) | ![Battle Arena](docs/screenshots/battle-arena.png) | ![On-Chain Txns](docs/screenshots/onchain-txns.png) | ![Verified Contracts](docs/screenshots/verified-contracts.png) |

---

## Key Features

- **IRL Car Spotting (Zero-Shot Local Vision)**: Capture or upload a car photo; local CLIP ONNX (`vision.py`) identifies the model and issues a signed claim ticket to collect the corresponding SPL car edition on MagicBlock ER.
- **Holographic 3D Collector Cards & 360° Studio**: Interactive metallic foil shader cards (flip front/back) and rotatable 3D car studio views for all 7 Series 01 models (*Bugatti Bolide, Ford GT40 Mk II, Ferrari 599 GTO, BMW X6 M Competition, Lancia 037 Stradale, BMW M4 Competition, Dodge Challenger R/T*).
- **Play the Market (P2P + Dealer Exchange)**: List owned car editions for other collectors or sell instantly to the Dealer at 80% liquidity. Every P2P purchase executes as a **single atomic 2-instruction SPL swap** (DX payment + car edition transfer) on MagicBlock ER with **0 SOL gas**.
- **Car Card Battle Arena (Pokémon-Style Clashes)**: Choose a car card from your garage, challenge a rival collector's card, pick a DX stake (`100`–`1,000 DX`), leverage **Class Type Advantages** (`Track > Muscle/SUV`, `Rally > Track/GT`, `Street > Rally/Le Mans`, etc.), unleash your car's **Signature Special Move**, and settle the wager automatically on MagicBlock ER.
- **Dedicated On-Chain `Txns` Tab & In-App Transaction Inspector**: Live MagicBlock ER & Solana Devnet L1 telemetry (slots, RPC latency, validator identity, payer SOL), unified transaction feed (`All`, `MagicBlock`, `Devnet L1`, `Tokens`, `Contracts`), 8/8 SPL balance verification, and a native **In-App Transaction Inspector** displaying decoded instructions, accounts, compute units, fees, and program logs.
- **Native Android APK (`com.streetdex.app`)**: Packaged with Capacitor 7, dark system bars, Android 15 edge-to-edge inset handling, custom launcher icons, camera permissions, hardware Back navigation, and automatic backend discovery.

---

## System Architecture & MagicBlock ER Flow

### 1. End-to-End Architecture

```mermaid
flowchart TB
    subgraph Android["Android APK (com.streetdex.app · Capacitor 7)"]
        UI["React 19 + Three.js Holo Cards & 3D Studio"]
        Arena["Card Battle Arena (3-Round Clash + Type Wheel)"]
        TxTab["On-Chain Txns Tab + In-App Tx Inspector"]
        Scanner["Camera / Photo Capture"]
    end

    subgraph Backend["StreetDex Node Server (server.mjs + chain.mjs)"]
        API["REST API (/api/state, /action, /scan, /chain, /tx, /verify)"]
        Vision["Local CLIP ONNX Vision Worker (vision.py)"]
        Rules["Deterministic Rules & Battle Engine (src/rules.js)"]
        SDK["@magicblock-labs/ephemeral-rollups-sdk + @solana/web3.js"]
    end

    subgraph Devnet["Solana Devnet L1 (api.devnet.solana.com)"]
        Mints["8 SPL Token Mints (DX + 7 Car Editions)"]
        Delegation["MagicBlock Delegation Program (DELeGGvX…RSaeSh)"]
        ESPL["MagicBlock E-SPL Program (SPLxh1LV…agv2)"]
    end

    subgraph Rollup["MagicBlock Ephemeral Rollup (devnet-as.magicblock.app)"]
        Validator["Asia Devnet Validator (MAS1Dt9q…Czk57)"]
        ERState["24 Delegated Ephemeral ATAs · 0 SOL Gas · Sub-sec Finality"]
    end

    UI & Arena & TxTab <--> API
    Scanner --> API --> Vision
    API --> Rules --> SDK
    SDK -- "1. One-time Mint, Issue & Delegate (L1)" --> Mints & ESPL --> Delegation
    Delegation -. "Delegates 24 ATAs" .-> Validator
    SDK -- "2. Live Trades, Spots, Rewards & Battle Wagers (0 SOL)" --> Validator --> ERState
    TxTab -. "3. Live RPC Proofs, Slots & OtterSec Verification" .-> Devnet & Rollup
```

### 2. Solana Devnet L1 → MagicBlock ER Delegation & Trade Flow

```mermaid
sequenceDiagram
    autonumber
    participant App as StreetDex Android App
    participant Server as StreetDex Backend (chain.mjs)
    participant L1 as Solana Devnet L1
    participant ER as MagicBlock Ephemeral Rollup

    Note over Server,L1: Setup Phase (Already Deployed on Devnet)
    Server->>L1: Create 8 SPL Mints (DX + 7 Cars) & Issue Collector ATAs
    Server->>L1: delegateSpl() via MagicBlock E-SPL (24 Ephemeral ATAs)
    L1-->>ER: Authority delegated to Validator MAS1Dt9q…Czk57

    Note over App,ER: Live Gameplay — P2P Trade or Car Card Battle
    App->>Server: POST /api/action (buy listing OR settle 3-round card battle)
    Server->>Server: Validate ownership, balances & deterministic battle outcome
    Server->>ER: transferSpl() — Atomic 2-ix P2P Swap or Battle Wager (0 SOL fee)
    ER-->>Server: Confirmed & Finalized in sub-second latency (~150-300ms)
    Server-->>App: Updated state + confirmed MagicBlock ER signature
    App->>Server: GET /api/tx?sig=...&layer=er (In-App Transaction Inspector)
    Server->>ER: getParsedTransaction(sig)
    ER-->>App: Slot, 0 SOL Fee, Compute Units, Decoded SPL Instructions & Logs
```

---

## Verified Smart Contracts & On-Chain Addresses

StreetDex executes directly on **4 official, audited Solana & MagicBlock programs** with **zero unverified custom contracts**. All upgradeable programs were verified live via `solana-verify get-program-hash -u d` against **OtterSec (`verify.osec.io`)** with byte-for-byte SHA-256 hash matches:

| Program | Program ID | Verification Status | Devnet On-Chain SHA-256 | Links |
|---|---|---|---|---|
| **MagicBlock Ephemeral SPL** | `SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2` | Verified (OtterSec) | `3c5e742181de6a286b1c683821ff7667b86eeaa91eb7b2dfb6e8a51f3251e9a9` | [Explorer](https://explorer.solana.com/address/SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2?cluster=devnet) · [OtterSec](https://verify.osec.io/status/SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2) · [Source](https://github.com/magicblock-labs/ephemeral-spl-token/tree/41476b754747f5555fbee92e0d2a57477150b912) |
| **MagicBlock Delegation** | `DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh` | Verified (OtterSec) | `8d11cc3d058ce53a6647b3c9ed2b93d3353964a0a08ff9c829918de2b8ff0d51` | [Explorer](https://explorer.solana.com/address/DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh?cluster=devnet) · [OtterSec](https://verify.osec.io/status/DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh) · [Source](https://github.com/magicblock-labs/delegation-program/tree/b4594955a3395c201c124b0fe2fff193a4aa4acb) |
| **Solana SPL Token** | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` | Verified · Frozen | `435df1e70f1ca6258eb01a4507701688c7f1a22656e3e4ef361db473bf478075` | [Explorer](https://explorer.solana.com/address/TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA?cluster=devnet) · [OtterSec](https://verify.osec.io/status/TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA) · [Source](https://github.com/solana-program/token/tree/a94dd19750dc3b2409f73e15bb74754935b2a489) |
| **Associated Token Account** | `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` | Immutable BPF Core | `BPFLoader2` | [Explorer](https://explorer.solana.com/address/ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL?cluster=devnet) |

### Deployed StreetDex Devnet SPL Mints (All 8 Active & 24/24 ATAs Delegated to MagicBlock ER)

- **MagicBlock ER Endpoint**: `https://devnet-as.magicblock.app`
- **MagicBlock Validator Identity**: [`MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57`](https://explorer.solana.com/address/MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57?cluster=devnet)

| Asset | Tier / Role | SPL Mint Address (Solana Devnet) | Explorer |
|---|---|---|---|
| **DX Credit** | In-Game Currency SPL | `5a4CFPDDXTtAswWjE5wafBVUrHJRarBWGMrz2TSTTBPy` | [View Mint](https://explorer.solana.com/address/5a4CFPDDXTtAswWjE5wafBVUrHJRarBWGMrz2TSTTBPy?cluster=devnet) |
| **Bugatti Bolide (2024)** | Mythic · Track | `BnoyiGgwSwS2TatK5Vf9k5qPvAuSAi1CpLChgS2NvC42` | [View Mint](https://explorer.solana.com/address/BnoyiGgwSwS2TatK5Vf9k5qPvAuSAi1CpLChgS2NvC42?cluster=devnet) |
| **Ford GT40 Mk II (1966)** | Legendary · Le Mans | `HrRZ43SUJRLHt7AXBFKJ1Cjs9Q5suYb7dpJgYkzUibnk` | [View Mint](https://explorer.solana.com/address/HrRZ43SUJRLHt7AXBFKJ1Cjs9Q5suYb7dpJgYkzUibnk?cluster=devnet) |
| **Ferrari 599 GTO (2010)** | Legendary · Grand tourer | `8zh7UgDCFGZUinXaceatyWcK4S5F36jDm4D9vQ2r5LU2` | [View Mint](https://explorer.solana.com/address/8zh7UgDCFGZUinXaceatyWcK4S5F36jDm4D9vQ2r5LU2?cluster=devnet) |
| **BMW X6 M Competition (2020)** | Epic · SUV | `372hU84eeMatd3n2CUpLVX8pu2PM8rR6iCTu92vbuWWb` | [View Mint](https://explorer.solana.com/address/372hU84eeMatd3n2CUpLVX8pu2PM8rR6iCTu92vbuWWb?cluster=devnet) |
| **Lancia 037 Stradale (1982)** | Epic · Rally | `3V2VuqdKn227Sy8MduezhLBtyX2g7PEWJnyhDrRkambw` | [View Mint](https://explorer.solana.com/address/3V2VuqdKn227Sy8MduezhLBtyX2g7PEWJnyhDrRkambw?cluster=devnet) |
| **BMW M4 Competition (2021)** | Rare · Street | `5j2BwnPSstLGjX5FP3FQRXynMPtr4GCqy43sxswGnGc7` | [View Mint](https://explorer.solana.com/address/5j2BwnPSstLGjX5FP3FQRXynMPtr4GCqy43sxswGnGc7?cluster=devnet) |
| **Dodge Challenger R/T (2015)** | Rare · Muscle | `6UKYUFzJAZcxTFxRngNKfCRjhLAKt5aBPRm5tipqgMJq` | [View Mint](https://explorer.solana.com/address/6UKYUFzJAZcxTFxRngNKfCRjhLAKt5aBPRm5tipqgMJq?cluster=devnet) |

---

## Why MagicBlock Ephemeral Rollups + Solana Devnet?

| Layer | Role in StreetDex | Why It Matters |
|---|---|---|
| **Solana Devnet L1** | Creates the 8 canonical SPL token mints, collector ATAs, and delegates token accounts via `delegateSpl()`. | Anchors verifiable SPL token identity, mint provenance, and L1 security. |
| **MagicBlock Ephemeral Rollup** | Executes every IRL car spot reward, Dealer buy/sell, atomic P2P collector trade, challenge payout, and **Car Card Battle wager** via `transferSpl()`. | **0 SOL gas fees** and **~170–300ms finality**, making rapid Pokémon-style card clashes and micro-trades feel like a native Web2 mobile game while remaining 100% verifiable on-chain. |

---

## Quick Start

### Prerequisites
- Node.js 20+
- Python 3.11+ (optional, for local CLIP ONNX vision scanning in `vision.py`)
- Android SDK + JDK 21 (for building the Android APK)

### 1. Install & Build
```bash
npm install
npm run build
```

### 2. Provision Devnet Mints & MagicBlock Delegations (First-Time Only)
Place a funded Solana Devnet keypair at `private/authority.json`, then run:
```bash
node chain.mjs setup        # Creates DX mint & delegates ATAs to MagicBlock ER
for i in 0 1 2 3 4 5 6; do node chain.mjs setup $i; done
```

### 3. Start the Backend Server
```bash
npm start
# Listening on http://0.0.0.0:5213
```

### 4. Run End-to-End On-Chain Tests
Tests live MagicBlock ER slots, Solana Devnet L1 slots, OtterSec smart contract verification, CLIP car recognition, atomic P2P swaps, live Car Card Battle wager settlement, and 8/8 SPL balance reconciliation:
```bash
npm test
```

### 5. Build & Install the Android APK
```bash
npm run build:apk
adb reverse tcp:5213 tcp:5213
adb install -r streetdex.apk
adb shell am start -n com.streetdex.app/.MainActivity
```

You can also download the prebuilt APK directly from the **Releases** tab of this repository.

---

## Tech Stack
- **Mobile**: Capacitor 7, Android Gradle (API 35), WebGL2 + 360° Turntable Fallback
- **Frontend**: React 19, Vite 8, Three.js (GLB 3D models + custom holographic foil GLSL shaders), Lucide Icons
- **Blockchain**: `@solana/web3.js`, `@solana/spl-token`, `@magicblock-labs/ephemeral-rollups-sdk`
- **AI Vision**: Zero-shot CLIP ViT-B/32 ONNX (`onnxruntime` + `tokenizers` + `Pillow`)

## License & Attribution
3D car models and holographic shader credits are documented in [public/licenses/ATTRIBUTION.md](public/licenses/ATTRIBUTION.md).
