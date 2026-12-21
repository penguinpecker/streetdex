import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { cars } from '../src/catalog.js'
import { players, resolveBattle } from '../src/rules.js'

const BASE = process.env.STREETDEX_URL || 'http://127.0.0.1:5213'

async function req(path, body, headers = {}) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Origin: 'http://localhost',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const data = await res.json()
  return { status: res.status, headers: res.headers, data }
}

test('1. State API health & Android Capacitor CORS headers', async () => {
  const { status, headers, data } = await req('/api/state')
  assert.equal(status, 200)
  assert.equal(headers.get('access-control-allow-origin'), 'http://localhost')
  assert.equal(data.endpoint, 'https://devnet-as.magicblock.app')
  assert.equal(data.validatorAddress, 'MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57')
  assert.ok(data.players.collector1 && data.players.collector2)
  assert.equal(Object.keys(data.cfg.series).length, 7)
})

test('2. Live MagicBlock ER, Solana Devnet telemetry & 4/4 Verified Smart Contracts', async () => {
  const { status, data } = await req('/api/chain?user=collector1&fresh=1')
  assert.equal(status, 200)
  assert.equal(data.er.status, 'online')
  assert.ok(data.er.slot > 0, 'Expected live MagicBlock ER slot')
  assert.equal(data.devnet.status, 'online')
  assert.ok(data.devnet.slot > 0, 'Expected live Solana Devnet slot')
  assert.equal(data.tokens.length, 8)
  assert.equal(data.allSynced, true, 'All 8 SPL token balances should match MagicBlock ER')
  assert.ok(data.contracts, 'Expected contracts verification payload')
  assert.equal(data.contracts.allVerified, true, 'All 6 on-chain programs must be verified')
  assert.equal(data.contracts.programs.length, 6, 'Expected 6 verified programs including MagicBlock VRF & StreetDex VRF Arena')
  assert.equal(data.contracts.audit.mintsVerified, 8, 'All 8 SPL mints must be active on Devnet')
  assert.equal(data.contracts.audit.delegatedAtas, 24, 'All 24 Ephemeral ATAs must be delegated to MagicBlock')
})

test('3. Local CLIP ONNX Vision Scanner detects car photo and rejects blank image', async () => {
  const carJpg = await sharp('public/images/2spot.webp').jpeg({ quality: 90 }).toBuffer()
  const scanCar = await req('/api/scan', { user: 'collector1', photo: carJpg.toString('base64') })
  assert.equal(scanCar.status, 200)
  assert.equal(scanCar.data.car, true, 'Expected CLIP vision to detect car')
  assert.ok(Array.isArray(scanCar.data.picks) && scanCar.data.picks.length === 3)
  assert.ok(scanCar.data.picks.includes(2), 'Expected Bugatti Bolide (index 2) in top 3 picks')
  assert.ok(typeof scanCar.data.ticket === 'string' && scanCar.data.ticket.length > 10)

  const blankJpg = await sharp({
    create: { width: 256, height: 256, channels: 3, background: { r: 245, g: 245, b: 245 } },
  })
    .jpeg()
    .toBuffer()
  const scanBlank = await req('/api/scan', { user: 'collector1', photo: blankJpg.toString('base64') })
  assert.equal(scanBlank.status, 200)
  assert.equal(scanBlank.data.car, false, 'Expected blank image to be rejected')
})

test('4. End-to-End On-Chain P2P Market Atomic Swap on MagicBlock ER', async () => {
  const before = (await req('/api/state')).data
  const carIndex = before.players.collector1.stock.findIndex((q) => q > 0)
  assert.ok(carIndex >= 0, 'collector1 must own at least one car')
  const testPrice = 1111

  // Step 4a: Apex lists car on collector market
  const listed = await req('/api/action', { type: 'list', user: 'collector1', i: carIndex, price: testPrice })
  assert.equal(listed.status, 200)
  const listing = listed.data.listings.find((l) => l.owner === 'collector1' && l.i === carIndex && l.price === testPrice)
  assert.ok(listing, 'Listing must appear in active listings')

  // Step 4b: Drift buys Apex's listing (atomic 2-instruction MagicBlock ER swap)
  const bought = await req('/api/action', {
    type: 'buy',
    user: 'collector2',
    i: carIndex,
    listing: listing.id,
    price: testPrice,
  })
  assert.equal(bought.status, 200)
  const swapTx = bought.data.history[0]
  assert.equal(swapTx.type, 'buy')
  assert.equal(swapTx.price, testPrice)
  assert.ok(swapTx.sig, 'Expected confirmed MagicBlock ER signature')

  // Step 4c: Inspect atomic swap transaction on MagicBlock ER RPC
  const inspected = await req(`/api/tx?sig=${encodeURIComponent(swapTx.sig)}&layer=er`)
  assert.equal(inspected.status, 200)
  assert.equal(inspected.data.status, 'finalized')
  assert.equal(inspected.data.fee, 0, 'MagicBlock ER transaction must be gasless (0 lamports)')
  assert.equal(inspected.data.instructions.length, 2, 'P2P purchase must execute 2 atomic SPL transfer instructions')

  // Step 4d: Restore car cleanly back to Apex via reverse P2P listing
  const relist = await req('/api/action', { type: 'list', user: 'collector2', i: carIndex, price: testPrice })
  const backListing = relist.data.listings.find((l) => l.owner === 'collector2' && l.i === carIndex && l.price === testPrice)
  assert.ok(backListing)
  const buyBack = await req('/api/action', {
    type: 'buy',
    user: 'collector1',
    i: carIndex,
    listing: backListing.id,
    price: testPrice,
  })
  assert.equal(buyBack.status, 200)
  assert.equal(buyBack.data.players.collector1.cash, before.players.collector1.cash)
  assert.equal(buyBack.data.players.collector2.cash, before.players.collector2.cash)
})

test('5. End-to-End On-Chain Car Card Battle Arena (MagicBlock VRF + ER Wager)', async () => {
  const before = (await req('/api/state')).data
  const myCar = before.players.collector1.stock.findIndex((q) => q > 0)
  const oppCar = before.players.collector2.stock.findIndex((q) => q > 0)
  assert.ok(myCar >= 0 && oppCar >= 0, 'Both collectors must own at least one car card')

  const moves = ['pwr', 'spd', 'rar']
  const specialRound = 0
  const wager = 100

  const battleRes = await req('/api/action', {
    type: 'battle',
    user: 'collector1',
    i: myCar,
    oppCar,
    wager,
    moves,
    specialRound,
  })
  assert.equal(battleRes.status, 200)
  const battleTx = battleRes.data.history[0]
  assert.equal(battleTx.type, 'battle')
  assert.equal(battleTx.price, wager)
  assert.ok(['collector1', 'collector2'].includes(battleTx.winner))
  assert.ok(battleTx.sig, 'Battle must produce a confirmed MagicBlock ER transaction signature')
  assert.ok(battleTx.vrfSig, 'Battle must produce a confirmed MagicBlock VRF request signature on Devnet')
  assert.equal(battleTx.vrfRandomness?.length, 64, 'Battle must record 32-byte verifiable MagicBlock VRF randomness')

  // Verify battle wager settled gaslessly on MagicBlock ER
  const inspected = await req(`/api/tx?sig=${encodeURIComponent(battleTx.sig)}&layer=er`)
  assert.equal(inspected.status, 200)
  assert.equal(inspected.data.status, 'finalized')
  assert.equal(inspected.data.fee, 0)
  assert.equal(inspected.data.instructions[0].programName, 'SPL Token')
  assert.equal(inspected.data.instructions[0].info.amount, String(wager))

  // Verify MagicBlock VRF request transaction on Solana Devnet
  const vrfInspected = await req(`/api/tx?sig=${encodeURIComponent(battleTx.vrfSig)}&layer=devnet`)
  assert.equal(vrfInspected.status, 200)
  assert.equal(vrfInspected.data.status, 'finalized')
  assert.ok(
    vrfInspected.data.instructions.some((ix) => ix.programId === 'dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7'),
    'Expected StreetDex VRF Arena instruction on Devnet'
  )
})

test('6. Solana Devnet L1 Delegation Transaction Proof Inspector', async () => {
  const state = (await req('/api/state')).data
  const delegateSig = state.cfg.users.collector1.delegate
  const inspected = await req(`/api/tx?sig=${encodeURIComponent(delegateSig)}&layer=devnet`)
  assert.equal(inspected.status, 200)
  assert.equal(inspected.data.status, 'finalized')
  assert.equal(inspected.data.layer, 'devnet')
  assert.ok(
    inspected.data.instructions.some((ix) => ix.programId === 'SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2'),
    'Expected MagicBlock E-SPL Delegation instruction on Devnet L1'
  )
  assert.ok(inspected.data.logs.length > 0)
})

test('7. Full 8-SPL-Account On-Chain Balance Sync Verification for Both Collectors', async () => {
  const state = (await req('/api/state')).data
  for (const user of players) {
    const p = state.players[user]
    const ver = await req('/api/verify', { user })
    assert.equal(ver.status, 200)
    assert.deepEqual(
      ver.data.values,
      [p.cash, ...p.stock],
      `On-chain MagicBlock ER balances for ${user} must match app state across all ${cars.length + 1} SPL accounts`
    )
  }
})
