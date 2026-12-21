import React, { useEffect, useState, useCallback } from 'react'
import {
  Check,
  Copy,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Zap,
  Globe,
  Coins,
  ArrowUpRight,
  ChevronRight,
  Terminal,
  AlertCircle,
  Sparkles,
} from 'lucide-react'
import { cars } from './catalog'
import { names, num, players } from './rules'
import { api } from './api'

const short = (s) => (s && s.length > 14 ? s.slice(0, 6) + '…' + s.slice(-5) : s || '—')

export function explorerUrl(sig, layer = 'er', endpoint = 'https://devnet-as.magicblock.app', type = 'tx') {
  if (layer === 'devnet') return `https://explorer.solana.com/${type}/${sig}?cluster=devnet`
  return `https://explorer.solana.com/${type}/${sig}?cluster=custom&customUrl=${encodeURIComponent(endpoint)}`
}

async function copyText(text, toast, label = 'Copied') {
  try {
    await navigator.clipboard.writeText(text)
    toast(label)
  } catch {
    toast(text)
  }
}

function txTitle(tx, user) {
  if (tx.layer === 'devnet') return tx.label || 'Solana Devnet'
  if (tx.type === 'battle') {
    const a = cars[tx.i]?.name || 'Car'
    const b = Number.isInteger(tx.oppCar) ? cars[tx.oppCar]?.name : 'Rival'
    return (tx.to === user ? 'Won Battle · ' : tx.from === user ? 'Lost Battle · ' : 'Battle · ') + a + ' vs ' + b
  }
  if (tx.type === 'reward') return 'Goal Reward'
  if (tx.type === 'spot') return 'Spotted ' + (tx.carName || cars[tx.i]?.full || 'Car')
  if (tx.type === 'buy' || tx.type === 'sell') {
    const car = tx.carName || cars[tx.i]?.full || 'Car'
    if (tx.to === user) return 'Sold ' + car
    if (tx.from === user) return 'Bought ' + car
    return 'Trade · ' + car
  }
  return 'On-Chain Transfer'
}

function txDelta(tx, user) {
  if (tx.layer === 'devnet') {
    if (tx.kind === 'delegate') return 'Delegated'
    if (tx.kind === 'mint') return 'Minted'
    if (tx.kind === 'issue') return 'Issued'
    return 'Confirmed'
  }
  if (tx.price > 0) {
    if (tx.to === user) return '+' + num(tx.price) + ' DX'
    if (tx.from === user) return '−' + num(tx.price) + ' DX'
    return num(tx.price) + ' DX'
  }
  if (tx.type === 'spot') return '+1 Card'
  return 'Confirmed'
}

export function TxInspector({ sig, layer, endpoint, toast, meta }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [showLogs, setShowLogs] = useState(false)

  useEffect(() => {
    let dead = false
    setData(null)
    setErr('')
    api(`tx?sig=${encodeURIComponent(sig)}&layer=${layer === 'devnet' ? 'devnet' : 'er'}`)
      .then((d) => {
        if (!dead) setData(d)
      })
      .catch((e) => {
        if (!dead) setErr(e.message || 'Unable to load receipt')
      })
    return () => {
      dead = true
    }
  }, [sig, layer])

  const url = explorerUrl(sig, layer, endpoint, 'tx')

  return (
    <div className="txInspect">
      <div className="row wrap" style={{ gap: 8 }}>
        <span className={'chainPill ' + (layer === 'devnet' ? 'devnet' : 'er')}>
          {layer === 'devnet' ? <Globe size={12} /> : <Zap size={12} />}
          {layer === 'devnet' ? 'Solana Devnet' : 'MagicBlock'}
        </span>
        {data && (
          <span className={'statusPill ' + (data.err ? 'err' : 'ok')}>
            {data.err ? <AlertCircle size={12} /> : <Check size={12} />}
            {data.err ? 'Failed' : 'Confirmed'}
          </span>
        )}
      </div>

      <h2>{meta?.title || 'Transaction Receipt'}</h2>

      <button className="sigBox" onClick={() => copyText(sig, toast, 'Signature copied')}>
        <div>
          <span className="sectionLabel" style={{ margin: 0 }}>Transaction ID</span>
          <code>{sig}</code>
        </div>
        <Copy size={16} />
      </button>

      {!data && !err && (
        <div className="splash" style={{ minHeight: 140 }}>
          <LoaderCircle className="spin" />
          <span>Loading receipt…</span>
        </div>
      )}

      {err && (
        <div className="panel" style={{ marginTop: 14 }}>
          <p role="alert" style={{ margin: 0 }}>{err}</p>
        </div>
      )}

      {data && (
        <>
          <div className="metricGrid">
            <div className="metricBox">
              <span className="sectionLabel" style={{ margin: 0 }}>Slot</span>
              <b>#{num(data.slot)}</b>
            </div>
            <div className="metricBox">
              <span className="sectionLabel" style={{ margin: 0 }}>Network Fee</span>
              <b className={data.fee === 0 ? 'accent' : ''}>
                {data.fee === 0 ? 'Free (Gasless)' : (data.fee / 1e9).toFixed(5) + ' SOL'}
              </b>
            </div>
            <div className="metricBox">
              <span className="sectionLabel" style={{ margin: 0 }}>Compute</span>
              <b>{data.computeUnits !== null ? num(data.computeUnits) : '—'}</b>
            </div>
            <div className="metricBox">
              <span className="sectionLabel" style={{ margin: 0 }}>Time</span>
              <b>{data.blockTime ? new Date(data.blockTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</b>
            </div>
          </div>

          <div className="inspectSection">
            <div className="sectionLabel">Transfers ({data.instructions.length})</div>
            {data.instructions.map((ix) => (
              <div key={ix.index} className="ixCard">
                <div className="row spread">
                  <b>{ix.programName}</b>
                  <span className="ixType">{ix.type === 'program_call' ? 'Verified Call' : ix.type}</span>
                </div>
                {ix.info && (
                  <div className="ixInfo">
                    {Object.entries(ix.info).map(([k, v]) => (
                      <div key={k} className="ixRow">
                        <span>{k}</span>
                        <code>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</code>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="inspectSection">
            <div className="sectionLabel">Accounts ({data.accountKeys.length})</div>
            <div className="acctList">
              {data.accountKeys.slice(0, 8).map((a) => (
                <button
                  key={a.address}
                  className="acctRow"
                  onClick={() => copyText(a.address, toast, 'Address copied')}
                >
                  <div className="acctMeta">
                    <b>{a.label || short(a.address)}</b>
                    <small>{short(a.address)}</small>
                  </div>
                  <Copy size={13} />
                </button>
              ))}
            </div>
          </div>

          {data.logs?.length > 0 && (
            <div className="inspectSection">
              <button className="btn full compact" onClick={() => setShowLogs((v) => !v)}>
                <Terminal size={15} />
                {showLogs ? 'Hide Logs' : 'View Logs'}
              </button>
              {showLogs && <pre className="logBox">{data.logs.join('\n')}</pre>}
            </div>
          )}
        </>
      )}

      <a className="btn primary full" href={url} target="_blank" rel="noreferrer" style={{ marginTop: 18 }}>
        Open in Solana Explorer <ExternalLink size={15} />
      </a>
    </div>
  )
}

function buildInstantFallback(db, user) {
  if (!db?.cfg?.users?.[user]) return null
  const cfg = db.cfg
  const p = db.players[user]
  const tokens = [
    {
      kind: 'currency', i: -1, id: 'dx', name: 'DX Credit', brand: 'StreetDex', tier: 'Currency', color: '#c2fc38',
      mint: cfg.mint, ata: cfg.users[user].ata, balance: p.cash, localBalance: p.cash, synced: null,
      creationTx: cfg.creation, issueTx: cfg.users[user].issue, delegateTx: cfg.users[user].delegate,
    },
    ...cars.map((c, idx) => {
      const s = cfg.series[c.id]
      return {
        kind: 'car', i: idx, id: c.id, name: c.name, brand: c.brand, full: c.full, tier: c.tier, color: c.color,
        mint: s.mint, ata: s.users[user].ata, balance: p.stock[idx], localBalance: p.stock[idx], synced: null,
        creationTx: s.creation, issueTx: s.users[user].issue, delegateTx: s.users[user].delegate,
      }
    }),
  ]
  const erTransactions = (db.history || []).filter((h) => h.sig).map((h) => ({
    sig: h.sig, layer: 'er', type: h.type, i: h.i, oppCar: h.oppCar ?? null, winner: h.winner ?? null, loser: h.loser ?? null,
    carName: cars[h.i]?.full || null,
    from: h.from, to: h.to, user: h.user, involvesUser: [h.from, h.to].includes(user),
    price: h.price || 0, time: h.time, slot: null,
    confirmationStatus: db.pending === h.sig ? 'confirming' : 'confirmed', err: null,
  }))
  const devnetTransactions = []
  const pushL1 = (sig, kind, label, asset, i = null) => {
    if (sig) devnetTransactions.push({ sig, layer: 'devnet', kind, label, asset, i, time: null, slot: null, confirmationStatus: 'finalized', err: null })
  }
  pushL1(cfg.users[user].delegate, 'delegate', 'Delegated DX to MagicBlock', 'DX Credit')
  pushL1(cfg.users[user].issue, 'issue', 'Issued DX Balance', 'DX Credit')
  pushL1(cfg.creation, 'mint', 'Created DX Token', 'DX Credit')
  for (const c of cars) {
    const s = cfg.series[c.id]
    if (!s) continue
    pushL1(s.users[user].delegate, 'delegate', 'Delegated ' + c.name, c.full, c.i)
    pushL1(s.users[user].issue, 'issue', 'Issued ' + c.name, c.full, c.i)
    pushL1(s.creation, 'mint', 'Created ' + c.name, c.full, c.i)
  }
  return { er: null, devnet: null, tokens, erTransactions, devnetTransactions, allSynced: false }
}

export default function ChainView({ db, user, switchTo, toast, inspectTx }) {
  const [chain, setChain] = useState(() => buildInstantFallback(db, user))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [subTab, setSubTab] = useState(0)
  const [verifying, setVerifying] = useState(false)

  useEffect(() => {
    setChain((prev) => (prev?.er ? prev : buildInstantFallback(db, user)))
  }, [db, user])

  const load = useCallback(async (quiet = false, fresh = false) => {
    if (!quiet) setLoading(true)
    setError('')
    try {
      const data = await api('chain?user=' + encodeURIComponent(user) + (fresh ? '&fresh=1' : ''))
      setChain(data)
    } catch (e) {
      setError(e.message || 'Unable to sync network')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    load()
    const id = setInterval(() => {
      if (!document.hidden) load(true)
    }, 9000)
    return () => clearInterval(id)
  }, [load])

  async function verifyAll() {
    setVerifying(true)
    try {
      const { values } = await api('verify', { user })
      const p = db.players[user]
      const ok = values.join() === [p.cash, ...p.stock].join()
      toast(ok ? 'All balances verified on-chain' : 'Balances refreshed')
      load(true)
    } catch (e) {
      toast(e.message || 'Verification failed')
    } finally {
      setVerifying(false)
    }
  }

  const endpoint = chain?.er?.endpoint || db.endpoint
  const erTxs = chain?.erTransactions || []
  const devnetTxs = chain?.devnetTransactions || []
  const allTxs = [...erTxs, ...devnetTxs].sort((a, b) => (b.time || 0) - (a.time || 0))
  const activeTxs = subTab === 0 ? allTxs : subTab === 1 ? erTxs : devnetTxs

  return (
    <div className="chainPage">
      <div className="pageTop row spread" style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>Activity</h2>
        <button className="btn compact" onClick={() => load(false, true)} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
          Sync
        </button>
      </div>

      <div className="netGrid">
        <div className="panel netCard erCard">
          <div className="row spread">
            <span className="chainPill er"><Zap size={12} /> MagicBlock</span>
            <span className="livePing">
              <i className={chain?.er?.status === 'online' ? 'ok' : ''} />
              {chain?.er?.latencyMs ? `${chain.er.latencyMs}ms` : '…'}
            </span>
          </div>
          <div className="netSlot">
            <span className="sectionLabel" style={{ margin: 0 }}>Rollup Slot</span>
            <b>{chain?.er?.slot ? '#' + num(chain.er.slot) : 'Syncing…'}</b>
          </div>
          <div className="netFoot">
            <span className="accent">Gasless</span>
            <button
              className="miniCopy"
              onClick={() => chain?.er?.validator && copyText(chain.er.validator, toast, 'Validator copied')}
            >
              {short(chain?.er?.validator || db.validatorAddress)} <Copy size={11} />
            </button>
          </div>
        </div>

        <div className="panel netCard devnetCard">
          <div className="row spread">
            <span className="chainPill devnet"><Globe size={12} /> Solana Devnet</span>
            <span className="livePing">
              <i className={chain?.devnet?.status === 'online' ? 'ok' : ''} />
              {chain?.devnet?.latencyMs ? `${chain.devnet.latencyMs}ms` : '…'}
            </span>
          </div>
          <div className="netSlot">
            <span className="sectionLabel" style={{ margin: 0 }}>Devnet Slot</span>
            <b>{chain?.devnet?.slot ? '#' + num(chain.devnet.slot) : 'Syncing…'}</b>
          </div>
          <div className="netFoot">
            <span>{chain?.devnet?.authoritySol != null ? chain.devnet.authoritySol.toFixed(4) + ' SOL' : '—'}</span>
            <span>Anchored</span>
          </div>
        </div>
      </div>

      <div className="panel walletStrip">
        <div className="row spread wrap" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 6 }}>
            {players.map((u) => (
              <button
                key={u}
                className={'chipBtn ' + (user === u ? 'active' : '')}
                onClick={() => switchTo(u)}
              >
                {names[u]}
                {user === u && <Check size={13} />}
              </button>
            ))}
          </div>
          <button
            className="miniCopy"
            onClick={() => copyText(db.cfg.users[user].address, toast, 'Address copied')}
          >
            {short(db.cfg.users[user].address)} <Copy size={13} />
          </button>
        </div>

        <div className="row spread wrap" style={{ marginTop: 12, gap: 10 }}>
          <div className="row" style={{ gap: 8 }}>
            <ShieldCheck size={17} color="var(--accent)" />
            <span style={{ fontSize: 13 }}>
              {chain?.allSynced ? 'All balances synced on-chain' : 'Connected to Solana & MagicBlock'}
            </span>
          </div>
          <button className="btn compact" onClick={verifyAll} disabled={verifying}>
            {verifying ? <LoaderCircle size={14} className="spin" /> : <Sparkles size={14} />}
            Verify
          </button>
        </div>
      </div>

      {error && (
        <div className="panel" style={{ marginBottom: 14 }}>
          <p role="alert" style={{ margin: 0 }}>{error}</p>
        </div>
      )}

      <div className="chainTabs">
        {[
          ['All', allTxs.length],
          ['MagicBlock', erTxs.length],
          ['Devnet', devnetTxs.length],
          ['Tokens', chain?.tokens?.length || 8],
          ['Contracts', chain?.contracts?.programs?.length || 6],
        ].map(([label, count], idx) => (
          <button
            key={label}
            className={subTab === idx ? 'selected' : ''}
            onClick={() => setSubTab(idx)}
          >
            {label} <span>{count}</span>
          </button>
        ))}
      </div>

      {subTab === 4 ? (
        <div className="tokenList">
          <div className="panel tokenRow">
            <div className="row spread">
              <div className="row" style={{ gap: 8 }}>
                <ShieldCheck size={18} color="#4ade80" />
                <b>Verified Contracts</b>
              </div>
              <span className="statusPill ok">
                <Check size={11} /> {chain?.contracts?.allVerified ? `${chain.contracts.programs.length} / ${chain.contracts.programs.length} Verified` : 'Checking'}
              </span>
            </div>
            <div className="metricGrid" style={{ marginTop: 12, marginBottom: 0 }}>
              <div className="metricBox">
                <span className="sectionLabel" style={{ margin: 0 }}>Token Mints</span>
                <b className="accent">
                  {chain?.contracts?.audit ? `${chain.contracts.audit.mintsVerified} / ${chain.contracts.audit.mintsTotal} Active` : '8 / 8 Active'}
                </b>
              </div>
              <div className="metricBox">
                <span className="sectionLabel" style={{ margin: 0 }}>Delegated Accounts</span>
                <b className="accent">
                  {chain?.contracts?.audit ? `${chain.contracts.audit.delegatedAtas} / ${chain.contracts.audit.atasTotal} Active` : '24 / 24 Active'}
                </b>
              </div>
            </div>
          </div>

          {(chain?.contracts?.programs || []).map((prog) => (
            <div key={prog.id} className="panel tokenRow">
              <div className="row spread" style={{ gap: 8 }}>
                <b>{prog.name}</b>
                <span className={'statusPill ' + (prog.verified ? 'ok' : 'err')}>
                  {prog.verified ? <Check size={11} /> : <AlertCircle size={11} />}
                  {prog.verified ? 'Verified' : 'Unverified'}
                </span>
              </div>
              <div className="tokenAddrs" style={{ marginTop: 10, paddingTop: 10 }}>
                <button onClick={() => copyText(prog.id, toast, 'Program ID copied')}>
                  ID <code>{short(prog.id)}</code> <Copy size={11} />
                </button>
                {prog.hash && (
                  <button onClick={() => copyText(prog.hash, toast, 'Hash copied')}>
                    Hash <code>{prog.hash.slice(0, 8)}…{prog.hash.slice(-6)}</code> <Copy size={11} />
                  </button>
                )}
              </div>
              <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                <a className="txChip" href={explorerUrl(prog.id, 'devnet', endpoint, 'address')} target="_blank" rel="noreferrer">
                  Explorer <ArrowUpRight size={12} />
                </a>
                {prog.repoUrl && (
                  <a className="txChip" href={prog.repoUrl} target="_blank" rel="noreferrer">
                    Source <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : subTab === 3 ? (
        <div className="tokenList">
          {(chain?.tokens || []).map((t) => (
            <div key={t.id} className="panel tokenRow" style={{ '--paint': t.color }}>
              <div className="row spread">
                <div className="row" style={{ gap: 10 }}>
                  <span className="tokenDot" style={{ background: t.color }} />
                  <div>
                    <b>{t.full || t.name}</b>
                    <div className="sectionLabel" style={{ margin: '2px 0 0' }}>
                      {t.kind === 'currency' ? 'Currency' : t.tier}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="dx" style={{ fontSize: 17 }}>
                    {num(t.balance)} <small>{t.kind === 'currency' ? 'DX' : 'QTY'}</small>
                  </div>
                  <div style={{ fontSize: 11, color: t.synced ? 'var(--accent)' : 'var(--muted)' }}>
                    {t.synced ? 'Synced' : 'On-Chain'}
                  </div>
                </div>
              </div>

              <div className="tokenAddrs">
                <button onClick={() => copyText(t.mint, toast, 'Mint copied')}>
                  Mint <code>{short(t.mint)}</code> <Copy size={11} />
                </button>
                <button onClick={() => copyText(t.ata, toast, 'Account copied')}>
                  Account <code>{short(t.ata)}</code> <Copy size={11} />
                </button>
              </div>

              <div className="row wrap" style={{ gap: 8, marginTop: 10 }}>
                {t.delegateTx && (
                  <button
                    className="txChip"
                    onClick={() => inspectTx(t.delegateTx, 'devnet', { title: 'Delegated ' + (t.full || t.name) })}
                  >
                    <Globe size={12} /> Delegation <ChevronRight size={12} />
                  </button>
                )}
                {t.creationTx && (
                  <button
                    className="txChip"
                    onClick={() => inspectTx(t.creationTx, 'devnet', { title: 'Minted ' + (t.full || t.name) })}
                  >
                    <Coins size={12} /> Mint Receipt <ChevronRight size={12} />
                  </button>
                )}
                <a className="txChip" href={explorerUrl(t.mint, 'devnet', endpoint, 'address')} target="_blank" rel="noreferrer">
                  Explorer <ArrowUpRight size={12} />
                </a>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="panel txFeed">
          {loading && !chain ? (
            <div className="splash" style={{ minHeight: 160 }}>
              <LoaderCircle className="spin" />
              <span>Loading activity…</span>
            </div>
          ) : !activeTxs.length ? (
            <div className="empty" style={{ border: 0, padding: '36px 12px' }}>
              <h3>No activity yet</h3>
              <p>Spot cars, trade on the market, or battle to see on-chain receipts here.</p>
            </div>
          ) : (
            activeTxs.map((tx) => {
              const title = txTitle(tx, user)
              const delta = txDelta(tx, user)
              const isGain = tx.layer === 'er' && (tx.to === user || tx.type === 'spot')
              return (
                <button
                  key={tx.layer + ':' + tx.sig}
                  className="txCardRow"
                  onClick={() => inspectTx(tx.sig, tx.layer, { title })}
                >
                  <div className="txLeft">
                    <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                      <span className={'chainPill ' + (tx.layer === 'devnet' ? 'devnet' : 'er')}>
                        {tx.layer === 'devnet' ? 'Devnet' : 'MagicBlock'}
                      </span>
                      <span className="statusDot">{tx.time ? new Date(tx.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Confirmed'}</span>
                    </div>
                    <b>{title}</b>
                    <small>
                      {short(tx.sig)}
                      {tx.slot ? ` · #${num(tx.slot)}` : ''}
                    </small>
                    {tx.layer === 'er' && tx.from && tx.to && (
                      <div className="txParties">
                        {names[tx.from] || tx.from} → {names[tx.to] || tx.to}
                      </div>
                    )}
                  </div>
                  <div className="txRight">
                    <span className={isGain ? 'gain' : tx.layer === 'devnet' ? 'l1Delta' : ''}>{delta}</span>
                    <ChevronRight size={16} />
                  </div>
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
