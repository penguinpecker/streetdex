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
  spd: { label: 'Velocity', short: 'SPD', icon: Gauge },
  pwr: { label: 'Redline', short: 'PWR', icon: Flame },
  trq: { label: 'Apex Grip', short: 'TRQ', icon: Shield },
  rar: { label: 'Aura', short: 'RAR', icon: Sparkles },
}

export default function BattleView({ db, user, act, busy, inspectTx, nav }) {
  const opp = players.find((x) => x !== user)
  const myOwned = useMemo(() => cars.filter((c) => db.players[user].stock[c.i] > 0), [db, user])
  const oppOwned = useMemo(() => cars.filter((c) => db.players[opp].stock[c.i] > 0), [db, opp])

  const [myIdx, setMyIdx] = useState(() => myOwned[0]?.i ?? 0)
  const [oppIdx, setOppIdx] = useState(() => oppOwned[0]?.i ?? 3)
  const [wager, setWager] = useState(250)
  const [stage, setStage] = useState('select')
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
        <h3>Battle Arena</h3>
        <p>Collect a car card to enter the arena.</p>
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
    setLog((prev) => [
      ...prev,
      `Round ${r.round} · ${moveName} (−${r.dmgToB} vs −${r.dmgToA} HP)`,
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
        const won = latestTx ? latestTx.winner === user : preview.playerWon
        setOutcome({
          won,
          hpA: r.hpA,
          hpB: r.hpB,
          wager,
          sig: latestTx?.sig || null,
          vrfSig: latestTx?.vrfSig || null,
          vrfRandomness: latestTx?.vrfRandomness || null,
          critA: latestTx?.critA ?? null,
          critB: latestTx?.critB ?? null,
        })
        setStage('settled')
      }
    }
  }

  const lastBattles = (db.history || []).filter((h) => h.type === 'battle').slice(0, 4)

  return (
    <div className="arenaPage">
      <div className="pageTop row spread" style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>Battle Arena</h2>
        <span className="chainPill er">
          <Zap size={12} /> VRF · Gasless
        </span>
      </div>

      <div className="panel vsStage">
        <div className="vsGrid">
          <div className={'fighterCard ' + (hit === 'me' ? 'hitFlash' : '')} style={{ '--paint': myCar.color }}>
            <div className="row spread">
              <span className="fighterOwner">{names[user]}</span>
              <span className="typeBadge">{myCar.series}</span>
            </div>
            <img src={`/images/${myCar.i}hero.webp`} alt={myCar.full} />
            <b>{myCar.name}</b>
            <div className="hpBar">
              <div style={{ width: `${hp.a}%` }} />
            </div>
            <div className="row spread hpMeta">
              <span>{hp.a} HP</span>
              <span style={{ color: myCar.color }}>{myCar.tier}</span>
            </div>
          </div>

          <div className="vsDivider">
            <Swords size={20} color="var(--lime)" />
            <span>VS</span>
            <small>{num(wager)} DX</small>
          </div>

          <div className={'fighterCard ' + (hit === 'opp' ? 'hitFlash' : '')} style={{ '--paint': oppCar.color }}>
            <div className="row spread">
              <span className="fighterOwner">{names[opp]}</span>
              <span className="typeBadge">{oppCar.series}</span>
            </div>
            <img src={`/images/${oppCar.i}hero.webp`} alt={oppCar.full} />
            <b>{oppCar.name}</b>
            <div className="hpBar opp">
              <div style={{ width: `${hp.b}%` }} />
            </div>
            <div className="row spread hpMeta">
              <span>{hp.b} HP</span>
              <span style={{ color: oppCar.color }}>{oppCar.tier}</span>
            </div>
          </div>
        </div>

        <div className="matchupBar">
          <span>
            {adv > 0
              ? `${myCar.series} beats ${oppCar.series} (+${adv})`
              : adv < 0
                ? `${oppCar.series} counters ${myCar.series}`
                : 'Balanced Matchup'}
          </span>
        </div>

        <div className="statGrid">
          {Object.entries(MOVE_META).map(([k, m]) => {
            const vA = myCar.stats[k]
            const vB = oppCar.stats[k]
            return (
              <div key={k} className="statPill">
                <span className="statLabel">{m.short}</span>
                <b className={vA >= vB ? 'accent' : ''}>{vA}</b>
                <small>{vB}</small>
              </div>
            )
          })}
        </div>
      </div>

      {stage === 'select' && (
        <div className="panel" style={{ marginBottom: 14 }}>
          <div className="sectionLabel">Your Card</div>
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
                <small>{c.series}</small>
              </button>
            ))}
          </div>

          <div className="sectionLabel" style={{ marginTop: 14 }}>Opponent</div>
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
                <small>{c.series}</small>
              </button>
            ))}
          </div>

          <div className="sectionLabel" style={{ marginTop: 14 }}>Stake</div>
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
            {canAfford ? `Battle for ${num(wager)} DX` : 'Insufficient DX'}
          </button>
        </div>
      )}

      {stage === 'fight' && (
        <div className="panel" style={{ marginBottom: 14 }}>
          <div className="row spread" style={{ marginBottom: 10 }}>
            <span className="sectionLabel accent" style={{ margin: 0 }}>Round {Math.min(3, moves.length + 1)} of 3</span>
            <span className="sectionLabel" style={{ margin: 0 }}>{specialRound === -1 ? 'Special Ready' : 'Special Used'}</span>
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
                    <small>{myCar.stats[k]}</small>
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
            {specialRound === -1 ? myCar.stats.move : 'Special Used'}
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

      {stage === 'settled' && outcome && (
        <div className={'panel resultCard ' + (outcome.won ? 'won' : 'lost')}>
          <div className="row spread">
            <span className="sectionLabel accent" style={{ margin: 0 }}>{outcome.won ? 'Victory' : 'Defeat'}</span>
            <Trophy size={18} color={outcome.won ? 'var(--lime)' : 'var(--muted)'} />
          </div>
          <h3>
            {outcome.won
              ? `${myCar.name} won +${num(outcome.wager)} DX`
              : `${oppCar.name} won ${num(outcome.wager)} DX`}
          </h3>
          <div className="battleLog">
            {log.map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
            {outcome.critA !== null && (
              <div className="accent">
                MagicBlock VRF Finish · +{outcome.critA} vs +{outcome.critB} Nitro ({outcome.vrfRandomness?.slice(0, 12)}…)
              </div>
            )}
          </div>
          <div className="row actions" style={{ marginTop: 14 }}>
            <button className="btn" onClick={() => setStage('select')}>
              <RotateCcw size={15} /> Rematch
            </button>
            {outcome.vrfSig && (
              <button
                className="btn"
                onClick={() =>
                  inspectTx(outcome.vrfSig, 'devnet', {
                    title: `MagicBlock VRF · ${myCar.name} vs ${oppCar.name}`,
                  })
                }
              >
                <Sparkles size={15} /> VRF Proof
              </button>
            )}
            {outcome.sig && (
              <button
                className="btn primary"
                onClick={() =>
                  inspectTx(outcome.sig, 'er', {
                    title: `${myCar.name} vs ${oppCar.name}`,
                  })
                }
              >
                <Activity size={15} /> Receipt
              </button>
            )}
          </div>
        </div>
      )}

      {lastBattles.length > 0 && (
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="sectionLabel">Recent Battles</div>
          {lastBattles.map((b) => {
            const win = b.winner === user
            return (
              <button
                key={b.sig}
                className="txCardRow"
                onClick={() =>
                  inspectTx(b.sig, 'er', {
                    title: `${cars[b.i]?.name} vs ${cars[b.oppCar]?.name}`,
                  })
                }
              >
                <div className="txLeft">
                  <b>
                    {cars[b.i]?.name} vs {cars[b.oppCar]?.name}
                  </b>
                  <small>
                    {names[b.winner]} won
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
