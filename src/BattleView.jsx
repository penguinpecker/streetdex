import React, { useState, useMemo } from 'react'
import {
  Swords,
  Zap,
  Gauge,
  Flame,
  Shield,
  Sparkles,
  Trophy,
  RotateCcw,
  ChevronRight,
  Activity,
} from 'lucide-react'
import { cars, typeBonus } from './catalog'
import { players, names, num, resolveBattle } from './rules'

const WAGERS = [100, 250, 500, 1000]
const MOVE_META = {
  spd: { label: 'Velocity Strike', short: 'SPD', icon: Gauge },
  pwr: { label: 'Redline Surge', short: 'PWR', icon: Flame },
  trq: { label: 'Apex Grip', short: 'TRQ', icon: Shield },
  rar: { label: 'Collector Aura', short: 'RAR', icon: Sparkles },
}

export default function BattleView({ db, user, act, busy, inspectTx, nav }) {
  const opp = players.find((x) => x !== user)
  const myOwned = useMemo(() => cars.filter((c) => db.players[user].stock[c.i] > 0), [db, user])
  const oppOwned = useMemo(() => cars.filter((c) => db.players[opp].stock[c.i] > 0), [db, opp])

  const [myIdx, setMyIdx] = useState(() => myOwned[0]?.i ?? 0)
  const [oppIdx, setOppIdx] = useState(() => oppOwned[0]?.i ?? 3)
  const [wager, setWager] = useState(250)
  const [stage, setStage] = useState('select') // select | fight | settled
  const [moves, setMoves] = useState([])
  const [specialRound, setSpecialRound] = useState(-1)
  const [log, setLog] = useState([])
  const [hp, setHp] = useState({ a: 100, b: 100 })
  const [hit, setHit] = useState('')
  const [outcome, setOutcome] = useState(null)

  const myCar = myOwned.find((c) => c.i === myIdx) || myOwned[0]
  const oppCar = oppOwned.find((c) => c.i === oppIdx) || oppOwned[0]

  if (!myCar || !oppCar) {
    return (
      <div className="empty">
        <h3>Card Arena Locked</h3>
        <p>Both collectors need at least one car card in their garage to battle. Spot a car IRL or buy one from the Market.</p>
        <button className="btn primary" onClick={() => nav('Spot')}>Spot a car</button>
      </div>
    )
  }

  const adv = typeBonus(myCar.series, oppCar.series)
  const myCash = db.players[user].cash
  const oppCash = db.players[opp].cash
  const canAfford = myCash >= wager && oppCash >= wager

  function startMatch() {
    setMoves([])
    setSpecialRound(-1)
    setLog([])
    setHp({ a: 100, b: 100 })
    setOutcome(null)
    setStage('fight')
  }

  async function playRound(stat, isSpecial = false) {
    if (busy || stage !== 'fight') return
    const roundIdx = moves.length
    const nextMoves = [...moves, stat]
    const nextSpec = isSpecial && specialRound === -1 ? roundIdx : specialRound
    const preview = resolveBattle(myCar.i, oppCar.i, nextMoves, nextSpec)
    const r = preview.rounds[roundIdx]

    setMoves(nextMoves)
    setSpecialRound(nextSpec)
    setHp({ a: r.hpA, b: r.hpB })
    setHit(r.dmgToB >= r.dmgToA ? 'opp' : 'me')
    setTimeout(() => setHit(''), 420)

    const moveName = r.useSpecA ? myCar.stats.move : MOVE_META[r.statA].label
    const oppMove = r.useSpecB ? oppCar.stats.move : MOVE_META[r.statB].label
    setLog((prev) => [
      ...prev,
      `R${r.round}: ${myCar.name} used ${moveName} (−${r.dmgToB} HP) · ${oppCar.name} countered with ${oppMove} (−${r.dmgToA} HP)`,
    ])

    if (nextMoves.length >= 3) {
      const data = await act('battle', myCar.i, {
        oppCar: oppCar.i,
        wager,
        moves: nextMoves,
        specialRound: nextSpec,
      })
      if (data) {
        const latestTx = data.history?.[0]
        setOutcome({
          won: preview.playerWon,
          hpA: r.hpA,
          hpB: r.hpB,
          wager,
          sig: latestTx?.sig || null,
        })
        setStage('settled')
      }
    }
  }

  const lastBattles = (db.history || []).filter((h) => h.type === 'battle').slice(0, 4)

  return (
    <div className="arenaPage">
      <div className="pageTop row spread" style={{ marginBottom: 16 }}>
        <div>
          <div className="mono accent">Card Clash · MagicBlock ER Wager</div>
          <h2 style={{ marginBottom: 0 }}>Battle Arena</h2>
        </div>
        <span className="chainPill er">
          <Zap size={12} /> 0 SOL Settlement
        </span>
      </div>

      {/* Live Versus Stage */}
      <div className="panel vsStage">
        <div className="vsGrid">
          {/* Player Card */}
          <div className={'fighterCard ' + (hit === 'me' ? 'hitFlash' : '')} style={{ '--paint': myCar.color }}>
            <div className="row spread">
              <span className="mono" style={{ fontSize: 10 }}>{names[user]}</span>
              <span className="typeBadge">{myCar.series}</span>
            </div>
            <img src={`/images/${myCar.i}hero.webp`} alt={myCar.full} />
            <b>{myCar.name}</b>
            <div className="hpBar">
              <div style={{ width: `${hp.a}%` }} />
            </div>
            <div className="row spread mono" style={{ fontSize: 10 }}>
              <span>HP {hp.a}/100</span>
              <span style={{ color: myCar.color }}>{myCar.tier}</span>
            </div>
          </div>

          <div className="vsDivider">
            <Swords size={22} color="var(--lime)" />
            <span>VS</span>
            <small>{num(wager)} DX</small>
          </div>

          {/* Opponent Card */}
          <div className={'fighterCard ' + (hit === 'opp' ? 'hitFlash' : '')} style={{ '--paint': oppCar.color }}>
            <div className="row spread">
              <span className="mono" style={{ fontSize: 10 }}>{names[opp]}</span>
              <span className="typeBadge">{oppCar.series}</span>
            </div>
            <img src={`/images/${oppCar.i}hero.webp`} alt={oppCar.full} />
            <b>{oppCar.name}</b>
            <div className="hpBar opp">
              <div style={{ width: `${hp.b}%` }} />
            </div>
            <div className="row spread mono" style={{ fontSize: 10 }}>
              <span>HP {hp.b}/100</span>
              <span style={{ color: oppCar.color }}>{oppCar.tier}</span>
            </div>
          </div>
        </div>

        <div className="matchupBar">
          <span>
            {adv > 0
              ? `⚡ ${myCar.series} beats ${oppCar.series} (+${adv} Type Advantage)`
              : adv < 0
                ? `⚠ ${oppCar.series} resists ${myCar.series} (${adv} Matchup)`
                : `⚖ Neutral Class Matchup (${myCar.series} vs ${oppCar.series})`}
          </span>
        </div>

        {/* Stat Comparison */}
        <div className="statGrid">
          {Object.entries(MOVE_META).map(([k, m]) => {
            const vA = myCar.stats[k]
            const vB = oppCar.stats[k]
            return (
              <div key={k} className="statPill">
                <span className="mono">{m.short}</span>
                <b className={vA >= vB ? 'accent' : ''}>{vA}</b>
                <small>vs {vB}</small>
              </div>
            )
          })}
        </div>
      </div>

      {/* Stage 1: Deck & Wager Selection */}
      {stage === 'select' && (
        <>
          <div className="panel" style={{ marginBottom: 14 }}>
            <div className="mono" style={{ marginBottom: 10 }}>1. Choose Your Car Card ({names[user]})</div>
            <div className="deckRow">
              {myOwned.map((c) => (
                <button
                  key={c.id}
                  className={'deckPick ' + (myCar.i === c.i ? 'selected' : '')}
                  style={{ '--paint': c.color }}
                  onClick={() => setMyIdx(c.i)}
                >
                  <img src={`/images/${c.i}side.webp`} alt={c.name} />
                  <b>{c.name}</b>
                  <small>{c.series} · PWR {c.stats.pwr}</small>
                </button>
              ))}
            </div>

            <div className="mono" style={{ margin: '14px 0 10px' }}>2. Challenge {names[opp]}&apos;s Card</div>
            <div className="deckRow">
              {oppOwned.map((c) => (
                <button
                  key={c.id}
                  className={'deckPick ' + (oppCar.i === c.i ? 'selected' : '')}
                  style={{ '--paint': c.color }}
                  onClick={() => setOppIdx(c.i)}
                >
                  <img src={`/images/${c.i}side.webp`} alt={c.name} />
                  <b>{c.name}</b>
                  <small>{c.series} · PWR {c.stats.pwr}</small>
                </button>
              ))}
            </div>

            <div className="mono" style={{ margin: '14px 0 10px' }}>3. MagicBlock ER Wager Stake</div>
            <div className="wagerRow">
              {WAGERS.map((w) => (
                <button
                  key={w}
                  className={'chipBtn ' + (wager === w ? 'active' : '')}
                  onClick={() => setWager(w)}
                >
                  {num(w)} DX
                </button>
              ))}
            </div>

            <button
              className="btn primary full"
              disabled={!canAfford || busy}
              onClick={startMatch}
            >
              <Swords size={18} />
              {canAfford ? `Start 3-Round Clash (${num(wager)} DX)` : 'Insufficient DX for Wager'}
            </button>
          </div>
        </>
      )}

      {/* Stage 2: Interactive 3-Round Battle */}
      {stage === 'fight' && (
        <div className="panel" style={{ marginBottom: 14 }}>
          <div className="row spread" style={{ marginBottom: 10 }}>
            <span className="mono accent">Round {Math.min(3, moves.length + 1)} / 3 · Pick Your Move</span>
            <span className="mono">{specialRound === -1 ? 'Special Ready' : 'Special Used'}</span>
          </div>

          <div className="moveGrid">
            {Object.entries(MOVE_META).map(([k, m]) => {
              const Icon = m.icon
              return (
                <button
                  key={k}
                  className="moveBtn"
                  disabled={busy}
                  onClick={() => playRound(k, false)}
                >
                  <Icon size={17} />
                  <div>
                    <b>{m.label}</b>
                    <small>{m.short} {myCar.stats[k]}</small>
                  </div>
                </button>
              )
            })}
          </div>

          <button
            className="btn primary full"
            style={{ marginTop: 10 }}
            disabled={busy || specialRound !== -1}
            onClick={() => playRound(myCar.stats.moveStat, true)}
          >
            <Zap size={17} />
            {specialRound === -1
              ? `SIGNATURE: ${myCar.stats.move} (+10 Boost)`
              : `${myCar.stats.move} already used`}
          </button>

          {log.length > 0 && (
            <div className="battleLog">
              {log.map((line, idx) => (
                <div key={idx}>{line}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Stage 3: Settled On-Chain Result */}
      {stage === 'settled' && outcome && (
        <div className={'panel resultCard ' + (outcome.won ? 'won' : 'lost')}>
          <div className="row spread">
            <span className="mono accent">{outcome.won ? 'VICTORY · MAGICBLOCK ER SETTLED' : 'DEFEAT · MAGICBLOCK ER SETTLED'}</span>
            <Trophy size={18} color={outcome.won ? 'var(--lime)' : 'var(--muted)'} />
          </div>
          <h3>
            {outcome.won
              ? `${myCar.name} won +${num(outcome.wager)} DX!`
              : `${oppCar.name} took −${num(outcome.wager)} DX`}
          </h3>
          <div className="battleLog">
            {log.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
          </div>
          <div className="row actions" style={{ marginTop: 14 }}>
            <button className="btn" onClick={() => setStage('select')}>
              <RotateCcw size={15} /> Rematch
            </button>
            {outcome.sig && (
              <button
                className="btn primary"
                onClick={() =>
                  inspectTx(outcome.sig, 'er', {
                    title: `${outcome.won ? 'Won' : 'Lost'} Battle · ${myCar.name} vs ${oppCar.name}`,
                  })
                }
              >
                <Activity size={15} /> Inspect On-Chain Tx
              </button>
            )}
          </div>
        </div>
      )}

      {/* Recent On-Chain Battles */}
      {lastBattles.length > 0 && (
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="mono" style={{ marginBottom: 8 }}>Recent On-Chain Battles</div>
          {lastBattles.map((b) => {
            const win = b.winner === user
            return (
              <button
                key={b.sig}
                className="txCardRow"
                onClick={() =>
                  inspectTx(b.sig, 'er', {
                    title: `Battle · ${cars[b.i]?.name} vs ${cars[b.oppCar]?.name}`,
                  })
                }
              >
                <div className="txLeft">
                  <b>
                    {win ? 'Won' : 'Lost'} · {cars[b.i]?.name} vs {cars[b.oppCar]?.name}
                  </b>
                  <small>
                    {names[b.winner]} beat {names[b.loser]} · {b.sig.slice(0, 6)}…{b.sig.slice(-5)}
                  </small>
                </div>
                <div className="txRight">
                  <span className={win ? 'gain' : ''}>{win ? '+' : '−'}{num(b.price)} DX</span>
                  <ChevronRight size={15} />
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
