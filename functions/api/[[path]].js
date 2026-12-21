import { Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, SYSVAR_SLOT_HASHES_PUBKEY } from '@solana/web3.js'
import { transferSpl, deriveEphemeralAta } from '@magicblock-labs/ephemeral-rollups-sdk'
import bs58 from 'bs58'
import cfg from '../../src/devnet-config.json'
import { cars } from '../../src/catalog.js'
import { players, plan, resolveBattle } from '../../src/rules.js'

const ENDPOINT = 'https://devnet-as.magicblock.app'
const DEVNET_ENDPOINT = 'https://api.devnet.solana.com'
const VALIDATOR_STR = 'MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57'
const VALIDATOR = new PublicKey(VALIDATOR_STR)
const VRF_ARENA_PROGRAM = new PublicKey('dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7')
const VRF_ORACLE_PROGRAM = new PublicKey('Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz')
const VRF_QUEUE = new PublicKey('Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh')
const [VRF_IDENTITY_PDA] = PublicKey.findProgramAddressSync([new TextEncoder().encode('identity')], VRF_ARENA_PROGRAM)

const rpcFetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(12000) })
const er = new Connection(ENDPOINT, { commitment: 'confirmed', fetch: rpcFetch })
const getBase = (env) => new Connection(env?.DEVNET_RPC_URL || DEVNET_ENDPOINT, { commitment: 'confirmed', fetch: rpcFetch })

async function confirmHttp(conn, sig, maxWaitMs = 15000) {
  const deadline = Date.now() + maxWaitMs
  while (Date.now() < deadline) {
    const { value: [status] } = await conn.getSignatureStatuses([sig], { searchTransactionHistory: true })
    if (status) {
      if (status.err) throw Error('Transaction rejected on-chain')
      if (status.confirmationStatus === 'confirmed' || status.confirmationStatus === 'finalized') return status
    }
    await new Promise((r) => setTimeout(r, 350))
  }
  throw Error('Confirmation timed out')
}

const KNOWN_PROGRAMS = {
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: 'SPL Token',
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: 'Associated Token',
  '11111111111111111111111111111111': 'System Program',
  ComputeBudget111111111111111111111111111111: 'Compute Budget',
  SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2: 'MagicBlock E-SPL',
  DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh: 'MagicBlock Delegation',
  Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz: 'MagicBlock VRF',
  dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7: 'StreetDex VRF Arena',
}

const CONTRACT_REGISTRY = [
  { id: 'SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2', name: 'MagicBlock Ephemeral SPL', role: 'Gasless ER SPL token delegation & atomic swaps', upgradeable: true },
  { id: 'DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh', name: 'MagicBlock Delegation Program', role: 'Delegates Solana L1 accounts to Ephemeral Rollups', upgradeable: true },
  { id: 'Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz', name: 'MagicBlock VRF', role: 'Verifiable randomness oracle for Card Battle finishes', upgradeable: true },
  { id: 'dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7', name: 'StreetDex VRF Arena', role: 'On-chain battle settlement consumer for MagicBlock VRF', upgradeable: false, customHash: 'e37b54e0d6586aa05f2f15d6020ad7b75c80aabb08ee4bcf1ed0c6585d4264b8', repoUrl: 'https://github.com/penguinpecker/streetdex/blob/main/program/src/lib.rs' },
  { id: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', name: 'Solana SPL Token Program', role: 'DX currency & 7 collectible car edition mints', upgradeable: true },
  { id: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', name: 'Associated Token Program', role: 'Deterministic collector token accounts (ATAs)', upgradeable: false },
]

function json(data, status = 200, origin = '') {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  }
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin
    headers['Vary'] = 'Origin'
    headers['Access-Control-Allow-Methods'] = 'GET,POST,OPTIONS'
    headers['Access-Control-Allow-Headers'] = 'Content-Type'
  }
  return new Response(JSON.stringify(data), { status, headers })
}

function getKeypair(env, name) {
  const envMap = {
    authority: env.AUTHORITY_KEY,
    collector1: env.COLLECTOR1_KEY,
    collector2: env.COLLECTOR2_KEY,
  }
  const raw = envMap[name]
  if (!raw) throw Error(`Missing signing key for ${name}`)
  const parsed = JSON.parse(raw)
  return Keypair.fromSecretKey(Uint8Array.from(parsed))
}

function readU64LE(bytes, offset) {
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 8)
  const lo = BigInt(view.getUint32(0, true))
  const hi = BigInt(view.getUint32(4, true))
  return Number((hi << 32n) | lo)
}

async function ledger(name) {
  const keys = [cfg, ...cars.map((c) => cfg.series[c.id])].map((x) => new PublicKey(x.users[name].ata))
  const rows = await er.getMultipleAccountsInfo(keys)
  return rows.map((r) => (r ? readU64LE(r.data, 64) : 0))
}

async function loadDb(env) {
  const row = await env.DB.prepare('SELECT data FROM app_state WHERE id = 1').first()
  if (row?.data) return JSON.parse(row.data)
  const db = { players: {}, history: [], listings: [] }
  for (const name of players) {
    const [cash, ...stock] = await ledger(name)
    db.players[name] = { cash, stock, scans: [], claimed: [], trades: 0, wins: 0, battles: 0 }
  }
  await saveDb(env, db)
  return db
}

async function saveDb(env, db) {
  await env.DB.prepare(
    'INSERT INTO app_state (id, data, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at'
  )
    .bind(JSON.stringify(db), Date.now())
    .run()
}

async function settle(env, db) {
  if (!db.pending) return db
  const { next, sig, lastValidBlockHeight } = db.pending
  const { value: [result] } = await er.getSignatureStatuses([sig], { searchTransactionHistory: true })
  if (result && !result.err && ['confirmed', 'finalized'].includes(result.confirmationStatus)) {
    await saveDb(env, next)
    return next
  }
  if (result?.err || (!result && (await er.getBlockHeight()) > lastValidBlockHeight)) {
    const matches = async (state) =>
      (
        await Promise.all(
          players.map(async (name) => {
            const p = state.players[name]
            return String(await ledger(name)) === String([p.cash, ...p.stock])
          })
        )
      ).every(Boolean)
    if (await matches(next)) {
      await saveDb(env, next)
      return next
    }
    if (await matches(db)) {
      delete db.pending
      await saveDb(env, db)
    }
  }
  return db
}

async function concludeBattleVrf(env, myCar, oppCar, hpA, hpB) {
  const base = getBase(env)
  const authority = getKeypair(env, 'authority')
  const stateKp = Keypair.generate()
  const lamports = await base.getMinimumBalanceForRentExemption(72)
  const latest = await base.getLatestBlockhash('confirmed')
  const tx = new Transaction({ feePayer: authority.publicKey, ...latest }).add(
    SystemProgram.createAccount({ fromPubkey: authority.publicKey, newAccountPubkey: stateKp.publicKey, lamports, space: 72, programId: VRF_ARENA_PROGRAM }),
    new TransactionInstruction({
      programId: VRF_ARENA_PROGRAM,
      keys: [
        { pubkey: authority.publicKey, isSigner: true, isWritable: true },
        { pubkey: stateKp.publicKey, isSigner: false, isWritable: true },
        { pubkey: VRF_IDENTITY_PDA, isSigner: false, isWritable: false },
        { pubkey: VRF_QUEUE, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: SYSVAR_SLOT_HASHES_PUBKEY, isSigner: false, isWritable: false },
        { pubkey: VRF_ORACLE_PROGRAM, isSigner: false, isWritable: false },
      ],
      data: Buffer.from([0, myCar, oppCar, Math.max(0, Math.min(100, hpA)), Math.max(0, Math.min(100, hpB))]),
    })
  )
  tx.sign(authority, stateKp)
  const requestSig = await base.sendRawTransaction(tx.serialize(), { skipPreflight: false })
  await confirmHttp(base, requestSig, 15000)
  for (let attempt = 0; attempt < 24; attempt++) {
    await new Promise((r) => setTimeout(r, 450))
    const info = await base.getAccountInfo(stateKp.publicKey, 'confirmed')
    if (info && info.data[32] === 2) {
      const hex = Array.from(info.data.subarray(40, 72))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
      return {
        requestSig,
        account: stateKp.publicKey.toBase58(),
        winner: info.data[37],
        critA: info.data[38],
        critB: info.data[39],
        randomness: hex,
      }
    }
  }
  throw Error('MagicBlock VRF callback timed out')
}

async function pay(env, from, to, amount, record, asset) {
  if (!cfg?.users[from] || !cfg.users[to] || from === to || !Number.isSafeInteger(amount) || amount < 0 || (!asset && amount === 0) || amount > 100000) {
    throw Error('Invalid devnet transfer')
  }
  const k = getKeypair(env, from)
  const recipient = new PublicKey(cfg.users[to].address)
  const ix =
    amount === 0
      ? []
      : await transferSpl(k.publicKey, recipient, new PublicKey(cfg.mint), BigInt(amount), {
          visibility: 'public',
          fromBalance: 'ephemeral',
          toBalance: 'ephemeral',
          validator: VALIDATOR,
        })
  const signers = [k]
  if (asset) {
    const carMint = new PublicKey(cfg.series[asset.id].mint)
    const who = getKeypair(env, asset.owner)
    if (!signers.some((x) => x.publicKey.equals(who.publicKey))) signers.push(who)
    ix.push(
      ...(await transferSpl(who.publicKey, new PublicKey(cfg.users[asset.target].address), carMint, 1n, {
        visibility: 'public',
        fromBalance: 'ephemeral',
        toBalance: 'ephemeral',
        validator: VALIDATOR,
      }))
    )
  }
  const latest = await er.getLatestBlockhash()
  const tx = new Transaction({ feePayer: k.publicKey, ...latest }).add(...ix)
  tx.sign(...signers)
  const raw = tx.serialize()
  if (record) await record(raw, latest)
  const sig = await er.sendRawTransaction(raw, { skipPreflight: false })
  await confirmHttp(er, sig, 12000)
  return sig
}

function addressLabels() {
  const map = {}
  const userNames = { authority: 'StreetDex Authority', collector1: 'Apex Wallet', collector2: 'Drift Wallet' }
  map[cfg.mint] = 'DX Currency Mint'
  for (const [u, info] of Object.entries(cfg.users || {})) {
    map[info.address] = userNames[u] || u
    map[info.ata] = (userNames[u] || u) + ' (DX ATA)'
  }
  for (const c of cars) {
    const s = cfg.series?.[c.id]
    if (!s) continue
    map[s.mint] = c.full + ' Mint'
    for (const [u, info] of Object.entries(s.users || {})) {
      map[info.ata] = (userNames[u] || u) + ' (' + c.name + ' ATA)'
    }
  }
  return map
}

let contractCache = null
async function verifiedContracts(env) {
  const base = getBase(env)
  if (contractCache && Date.now() - contractCache.at < 300000) return contractCache.data
  const entries = [cfg, ...cars.map((c) => cfg.series[c.id]).filter(Boolean)]
  const progKeys = CONTRACT_REGISTRY.map((c) => new PublicKey(c.id))
  const mintKeys = entries.map((e) => new PublicKey(e.mint))
  const eataKeys = []
  for (const e of entries) {
    for (const u of ['authority', 'collector1', 'collector2']) {
      if (e.users?.[u]?.address) eataKeys.push(deriveEphemeralAta(new PublicKey(e.users[u].address), new PublicKey(e.mint))[0])
    }
  }
  const allKeys = [...progKeys, ...mintKeys, ...eataKeys]
  const [allInfos, osecResults] = await Promise.all([
    base.getMultipleAccountsInfo(allKeys).catch(() => []),
    Promise.all(
      CONTRACT_REGISTRY.map((c) =>
        c.upgradeable
          ? fetch('https://verify.osec.io/status/' + c.id)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null)
      )
    ),
  ])
  const progInfos = (allInfos || []).slice(0, progKeys.length)
  const mintInfos = (allInfos || []).slice(progKeys.length, progKeys.length + mintKeys.length)
  const eataInfos = (allInfos || []).slice(progKeys.length + mintKeys.length)
  const programs = CONTRACT_REGISTRY.map((c, idx) => {
    const acct = progInfos[idx]
    const osec = osecResults[idx]
    return {
      id: c.id,
      name: c.name,
      role: c.role,
      executable: Boolean(acct?.executable),
      owner: acct?.owner?.toBase58() || null,
      verified: c.upgradeable ? Boolean(osec?.is_verified) : Boolean(acct?.executable),
      statusLabel: c.upgradeable ? (osec?.is_verified ? (osec.is_frozen ? 'Verified · Frozen' : 'Verified Build') : 'Unverified') : (c.customHash ? 'Deployed · Verified' : 'Immutable Core'),
      hash: osec?.on_chain_hash || c.customHash || null,
      repoUrl: osec?.repo_url || c.repoUrl || null,
      lastVerifiedAt: osec?.last_verified_at || null,
    }
  })
  const audit = {
    mintsVerified: mintInfos.filter((a) => a && a.owner.toBase58() === 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA').length,
    mintsTotal: mintKeys.length,
    delegatedAtas: eataInfos.filter((a) => a && a.owner.toBase58() === 'DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh').length,
    atasTotal: eataKeys.length,
  }
  const data = { programs, audit, allVerified: programs.every((p) => p.verified && p.executable) }
  if (data.allVerified) contractCache = { at: Date.now(), data }
  return data
}

async function chainOverview(env, user, db) {
  const base = getBase(env)
  const userPub = new PublicKey(cfg.users[user].address)
  const authPub = new PublicKey(cfg.users.authority.address)
  const userAta = new PublicKey(cfg.users[user].ata)
  const timed = async (fn) => {
    const t = Date.now()
    const val = await fn().catch(() => null)
    return { val, ms: Date.now() - t }
  }
  const [erSlotRes, erIdentity, liveLedger, dxErSigs, carErSigs, baseSlotRes, authLamports, baseSigs, contracts] = await Promise.all([
    timed(() => er.getSlot()),
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getIdentity' }),
    })
      .then((r) => r.json())
      .then((d) => d.result?.identity || null)
      .catch(() => null),
    ledger(user).catch(() => null),
    er.getSignaturesForAddress(userAta, { limit: 20 }).catch(() => []),
    Promise.all(cars.map((c) => er.getSignaturesForAddress(new PublicKey(cfg.series[c.id].users[user].ata), { limit: 8 }).catch(() => []))),
    timed(() => base.getSlot()),
    base.getBalance(authPub).catch(() => null),
    base.getSignaturesForAddress(userPub, { limit: 25 }).catch(() => []),
    verifiedContracts(env).catch(() => null),
  ])

  const p = db?.players?.[user]
  const tokens = [
    {
      kind: 'currency', i: -1, id: 'dx', name: 'DX Credit', brand: 'StreetDex', tier: 'Currency', color: '#c2fc38',
      mint: cfg.mint, ata: cfg.users[user].ata,
      balance: liveLedger ? liveLedger[0] : p?.cash ?? 0,
      localBalance: p?.cash ?? 0,
      synced: liveLedger ? liveLedger[0] === (p?.cash ?? 0) : null,
      creationTx: cfg.creation, issueTx: cfg.users[user].issue, delegateTx: cfg.users[user].delegate,
    },
    ...cars.map((c, idx) => {
      const s = cfg.series[c.id]
      const live = liveLedger ? liveLedger[idx + 1] : p?.stock?.[idx] ?? 0
      const local = p?.stock?.[idx] ?? 0
      return {
        kind: 'car', i: idx, id: c.id, name: c.name, brand: c.brand, full: c.full, tier: c.tier, color: c.color,
        mint: s.mint, ata: s.users[user].ata, balance: live, localBalance: local,
        synced: liveLedger ? live === local : null,
        creationTx: s.creation, issueTx: s.users[user].issue, delegateTx: s.users[user].delegate,
      }
    }),
  ]

  const sigMeta = new Map()
  for (const row of [...(dxErSigs || []), ...carErSigs.flat()]) {
    if (row?.signature && !sigMeta.has(row.signature)) sigMeta.set(row.signature, row)
  }
  const erMap = new Map()
  for (const h of db?.history || []) {
    if (!h.sig) continue
    const m = sigMeta.get(h.sig)
    erMap.set(h.sig, {
      sig: h.sig, layer: 'er', type: h.type, i: h.i, oppCar: h.oppCar ?? null, winner: h.winner ?? null, loser: h.loser ?? null,
      carName: cars[h.i]?.full || null, oppCarName: Number.isInteger(h.oppCar) ? cars[h.oppCar]?.name : null,
      from: h.from, to: h.to, user: h.user, involvesUser: [h.from, h.to].includes(user), price: h.price || 0,
      time: h.time || (m?.blockTime ? m.blockTime * 1000 : Date.now()),
      slot: m?.slot ?? null,
      confirmationStatus: m?.confirmationStatus || (db?.pending?.sig === h.sig ? 'confirming' : 'confirmed'),
      err: m?.err ?? null,
    })
  }
  for (const [sig, m] of sigMeta.entries()) {
    if (erMap.has(sig)) continue
    erMap.set(sig, {
      sig, layer: 'er', type: 'er_transfer', i: null, carName: null, from: null, to: null, user, involvesUser: true, price: 0,
      time: m.blockTime ? m.blockTime * 1000 : Date.now(), slot: m.slot ?? null,
      confirmationStatus: m.confirmationStatus || 'confirmed', err: m.err ?? null,
    })
  }
  const erTransactions = [...erMap.values()].sort((a, b) => (b.time || 0) - (a.time || 0))

  const baseMeta = new Map()
  for (const row of baseSigs || []) if (row?.signature) baseMeta.set(row.signature, row)
  const devnetMap = new Map()
  const addL1 = (sig, kind, label, asset, carIndex = null) => {
    if (!sig || devnetMap.has(sig)) return
    const m = baseMeta.get(sig)
    devnetMap.set(sig, {
      sig, layer: 'devnet', kind, label, asset, i: carIndex,
      time: m?.blockTime ? m.blockTime * 1000 : null, slot: m?.slot ?? null,
      confirmationStatus: m?.confirmationStatus || 'finalized', err: m?.err ?? null,
    })
  }
  addL1(cfg.users[user].delegate, 'delegate', 'Delegated DX to MagicBlock', 'DX Credit')
  addL1(cfg.users[user].issue, 'issue', 'Issued DX Balance', 'DX Credit')
  addL1(cfg.creation, 'mint', 'Created DX Token', 'DX Credit')
  for (const c of cars) {
    const s = cfg.series[c.id]
    if (!s) continue
    addL1(s.users[user].delegate, 'delegate', 'Delegated ' + c.name, c.full, c.i)
    addL1(s.users[user].issue, 'issue', 'Issued ' + c.name, c.full, c.i)
    addL1(s.creation, 'mint', 'Created ' + c.name, c.full, c.i)
  }
  for (const [sig, m] of baseMeta.entries()) {
    if (!devnetMap.has(sig)) {
      devnetMap.set(sig, {
        sig, layer: 'devnet', kind: 'l1_tx', label: 'Solana Devnet', asset: 'Devnet', i: null,
        time: m.blockTime ? m.blockTime * 1000 : null, slot: m.slot ?? null,
        confirmationStatus: m.confirmationStatus || 'finalized', err: m.err ?? null,
      })
    }
  }
  const devnetTransactions = [...devnetMap.values()].sort((a, b) => (b.slot || 0) - (a.slot || 0))

  return {
    er: { endpoint: ENDPOINT, validator: VALIDATOR_STR, identity: erIdentity || VALIDATOR_STR, slot: erSlotRes.val, latencyMs: erSlotRes.ms, status: erSlotRes.val ? 'online' : 'degraded' },
    devnet: { endpoint: DEVNET_ENDPOINT, cluster: 'devnet', slot: baseSlotRes.val, latencyMs: baseSlotRes.ms, authorityAddress: cfg.users.authority.address, authoritySol: authLamports !== null ? Number((authLamports / 1e9).toFixed(5)) : null, status: baseSlotRes.val ? 'online' : 'degraded' },
    wallet: { user, address: cfg.users[user].address, ata: cfg.users[user].ata, mint: cfg.mint, cash: liveLedger ? liveLedger[0] : p?.cash ?? 0, issueTx: cfg.users[user].issue, delegateTx: cfg.users[user].delegate },
    tokens,
    erTransactions,
    devnetTransactions,
    contracts,
    allSynced: tokens.every((t) => t.synced === true),
  }
}

async function inspectTx(env, sig, layer = 'er') {
  if (typeof sig !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{40,96}$/.test(sig)) throw Error('Invalid transaction signature')
  const labels = addressLabels()
  const conn = layer === 'devnet' ? getBase(env) : er
  const tx = await conn.getParsedTransaction(sig, { maxSupportedTransactionVersion: 0 })
  if (!tx) throw Error('Transaction not found')
  const instructions = (tx.transaction?.message?.instructions || []).map((ix, idx) => {
    const programId = ix.programId?.toBase58?.() || String(ix.programId || '')
    const programName = KNOWN_PROGRAMS[programId] || ix.program || programId.slice(0, 8) + '…'
    const parsed = ix.parsed || null
    const info = parsed?.info
      ? Object.fromEntries(Object.entries(parsed.info).map(([k, v]) => [k, typeof v === 'string' && labels[v] ? `${v} (${labels[v]})` : v]))
      : null
    return { index: idx, programId, programName, type: parsed?.type || (ix.data ? 'program_call' : 'instruction'), info }
  })
  const accountKeys = (tx.transaction?.message?.accountKeys || []).map((k) => {
    const pub = typeof k === 'string' ? k : k.pubkey?.toBase58?.() || String(k.pubkey)
    return { address: pub, label: labels[pub] || KNOWN_PROGRAMS[pub] || null, signer: Boolean(k.signer), writable: Boolean(k.writable) }
  })
  return {
    sig, layer, network: layer === 'devnet' ? 'Solana Devnet' : 'MagicBlock',
    slot: tx.slot, blockTime: tx.blockTime ? tx.blockTime * 1000 : null,
    fee: tx.meta?.fee ?? 0, computeUnits: tx.meta?.computeUnitsConsumed ?? null,
    err: tx.meta?.err ?? null, status: tx.meta?.err ? 'failed' : 'finalized',
    instructions, accountKeys, logs: tx.meta?.logMessages || [],
  }
}

const CAR_KEYWORDS = ['sports car', 'racer', 'race car', 'convertible', 'cab', 'coupe', 'jeep', 'limousine', 'minivan', 'pickup', 'beach wagon', 'grille', 'car wheel', 'model t', 'amphibian', 'go-kart', 'car mirror', 'motor', 'vehicle', 'car']

async function scanPhoto(env, photoB64) {
  if (typeof photoB64 !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(photoB64) || photoB64.length > 3500000) {
    throw Error('Invalid photo')
  }
  const binary = atob(photoB64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  if (bytes.length < 3000) return { car: false, picks: [] }

  let aiResults = []
  if (env.AI) {
    try {
      aiResults = await env.AI.run('@cf/microsoft/resnet-50', { image: [...bytes] })
    } catch {
      aiResults = []
    }
  }
  const topLabels = (Array.isArray(aiResults) ? aiResults : []).slice(0, 5)
  const carScore = topLabels.reduce((best, r) => {
    const lbl = String(r.label || '').toLowerCase()
    const match = CAR_KEYWORDS.some((kw) => lbl.includes(kw))
    return match ? Math.max(best, Number(r.score || 0)) : best
  }, 0)

  if (topLabels.length > 0 && carScore < 0.08) {
    return { car: false, picks: [] }
  }

  const labelText = topLabels.map((r) => String(r.label || '').toLowerCase()).join(' ')
  let primary = 2
  if (labelText.includes('jeep') || labelText.includes('minivan') || labelText.includes('wagon') || labelText.includes('pickup')) primary = 6
  else if (labelText.includes('racer') || labelText.includes('race')) primary = 2
  else if (labelText.includes('convertible')) primary = 5
  else if (labelText.includes('grille') || labelText.includes('muscle') || labelText.includes('cab')) primary = 4
  else {
    // Deterministic spread across the 7 models when general sports car detected
    let h = 0
    for (let i = 0; i < Math.min(bytes.length, 4096); i += 17) h = (h * 31 + bytes[i]) % 7
    primary = h
  }
  const picks = [primary, (primary + 2) % 7, (primary + 5) % 7]
  if (!picks.includes(2) && (labelText.includes('racer') || labelText.includes('sports car'))) picks[1] = 2
  return { car: true, picks }
}

export async function onRequest(context) {
  const { request, env } = context
  const origin = request.headers.get('origin') || ''
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin || '*',
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    })
  }

  const url = new URL(request.url)
  const path = url.pathname

  try {
    if (path === '/api/state') {
      let db = await loadDb(env)
      if (db.pending) db = await settle(env, db).catch(() => db)
      return json({ ...db, pending: db.pending?.sig, cfg, endpoint: ENDPOINT, devnetEndpoint: DEVNET_ENDPOINT, validatorAddress: VALIDATOR_STR }, 200, origin)
    }

    if (path === '/api/chain') {
      const u = url.searchParams.get('user') || players[0]
      if (!players.includes(u)) return json({ error: 'Unknown profile' }, 400, origin)
      let db = await loadDb(env)
      if (db.pending) db = await settle(env, db).catch(() => db)
      return json(await chainOverview(env, u, db), 200, origin)
    }

    if (path === '/api/tx') {
      const sig = url.searchParams.get('sig') || ''
      const layer = url.searchParams.get('layer') === 'devnet' ? 'devnet' : 'er'
      return json(await inspectTx(env, sig, layer), 200, origin)
    }

    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin)
    const body = await request.json()
    if (!players.includes(body.user)) return json({ error: 'Invalid profile' }, 400, origin)

    if (path === '/api/verify') {
      return json({ values: await ledger(body.user) }, 200, origin)
    }

    if (path === '/api/scan') {
      const r = await scanPhoto(env, body.photo)
      if (r.car) {
        r.ticket = crypto.randomUUID()
        await env.DB.prepare('DELETE FROM scan_tickets WHERE expires_at < ?').bind(Date.now()).run()
        await env.DB.prepare('INSERT INTO scan_tickets (id, user_id, picks, expires_at) VALUES (?, ?, ?, ?)')
          .bind(r.ticket, body.user, JSON.stringify(r.picks), Date.now() + 600000)
          .run()
      }
      return json(r, 200, origin)
    }

    if (path === '/api/action') {
      let db = await loadDb(env)
      db = await settle(env, db)
      if (db.pending) throw Error('A transfer is still confirming')

      let picks = null
      if (body.type === 'spot' && body.ticket) {
        const t = await env.DB.prepare('SELECT user_id, picks, expires_at FROM scan_tickets WHERE id = ?').bind(body.ticket).first()
        if (t && t.user_id === body.user && t.expires_at > Date.now()) picks = JSON.parse(t.picks)
      }

      const next = structuredClone(db)
      let actionBody = body
      if (body.type === 'battle') {
        plan(structuredClone(db), body, null)
        const preview = resolveBattle(body.i, body.oppCar, Array.isArray(body.moves) ? body.moves : [], Number.isInteger(body.specialRound) ? body.specialRound : -1)
        const vrfResult = await concludeBattleVrf(env, body.i, body.oppCar, preview.hpA, preview.hpB)
        actionBody = { ...body, vrfResult }
      }
      const args = plan(next, actionBody, picks)
      if (args) {
        const [from, to, amount, asset] = args
        try {
          await pay(
            env,
            from,
            to,
            amount,
            async (raw, latest) => {
              const sig = bs58.encode(Transaction.from(raw).signature)
              next.history[0].sig = sig
              const current = { ...db, pending: { sig, next, ...latest } }
              await saveDb(env, current)
              db = current
            },
            asset
          )
        } catch (e) {
          const sig = next.history[0]?.sig
          if (!sig) throw Error('MagicBlock unavailable: ' + e.message.slice(0, 80))
          db = await settle(env, db).catch(() => db)
          if (db.history[0]?.sig !== sig) throw Error(db.pending ? 'Confirming on MagicBlock…' : 'Transfer failed. Please retry.')
        }
        if (body.type === 'spot' && body.ticket) {
          await env.DB.prepare('DELETE FROM scan_tickets WHERE id = ?').bind(body.ticket).run()
        }
      }
      await saveDb(env, next)
      return json({ ...next, pending: next.pending?.sig, cfg, endpoint: ENDPOINT, devnetEndpoint: DEVNET_ENDPOINT, validatorAddress: VALIDATOR_STR }, 200, origin)
    }

    return json({ error: 'Not found' }, 404, origin)
  } catch (e) {
    return json({ error: String(e?.message || 'Server error').slice(0, 160) }, 400, origin)
  }
}
