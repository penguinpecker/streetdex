import React,{useEffect,useRef,useState,lazy,Suspense} from 'react'
import {createRoot} from 'react-dom/client'
import {Warehouse,ChartNoAxesCombined,Trophy,ArrowUpRight,ScanLine,Wallet,ChevronRight,ChevronLeft,ChevronDown,X,Box,Search,ArrowDownUp,Check,Activity,Copy,ExternalLink,ShieldCheck,LoaderCircle,Sun,Moon,Star,Layers,ArrowRight,LockKeyhole,Server,Swords} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import {cars} from './catalog'
import {players,names,goals,num,offer} from './rules'
import {api,getCurrentApiBase,getSavedApiBase,setSavedApiBase,isNativeApp} from './api'
import Scan from './Scan'
import ChainView,{TxInspector,explorerUrl} from './ChainView'
import BattleView from './BattleView'
const view=name=>lazy(()=>import('./Views').then(m=>({default:m[name]})))
const Holo=view('Holo'),Studio=view('Studio')
const img=(c,angle='hero')=>'/images/'+c.i+angle+'.webp'
const pages=['Garage','Market','Spot','Battle','Txns','Challenges','Profile']
const mobileTabs=[['Garage','Garage',Warehouse],['Market','Market',ChartNoAxesCombined],['Spot','Spot',ScanLine],['Battle','Battle',Swords],['Txns','Txns',Activity]]
const desktopTabs=['Garage','Market','Battle','Txns','Challenges']
const pageNow=()=>pages.includes(location.hash.slice(1))?location.hash.slice(1):'Garage'
function dx(n){return <span className="dx">{num(n)} <small>DX</small></span>}
const short=s=>s.slice(0,6)+'…'+s.slice(-5)
function explorer(s,url='devnet',type='tx'){return 'https://explorer.solana.com/'+type+'/'+s+'?cluster='+(url==='devnet'?url:'custom&customUrl='+encodeURIComponent(url))}
function link(label,url){return <a href={url} target="_blank" rel="noreferrer">{label} <ExternalLink size={14}/></a>}
function Badge({c}){return <span className="tier" style={{color:c.color}}><i/>{c.tier}</span>}
function Hero({owned,open,favorite,setFavorite}){
 const [i,select]=useState(0),start=useRef(),c=owned[i%owned.length]
 const cycle=d=>select((owned.indexOf(c)+d+owned.length)%owned.length)
 return <section className="hero" onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{let d=e.changedTouches[0].clientX-start.current;if(Math.abs(d)>55)cycle(Math.sign(-d))}}>
 <div className="set"><div className="panels"/><div className="floor"/><div className="light"/><div className="grain"/></div>
 <div className="heroInner" key={c.i}>
 <div className="heroTitle"><div className="kicker"><span className="racing"/> {c.brand} <span className="slash">/</span> {c.year}</div>
 <h1 className={c.name.length>10?'long':''}>{c.name}</h1><div className="row stats"><Badge c={c}/><span className="sep"/>{dx(c.price)}</div></div>
 <div className="showcar"><div className="shadow"/><img className="reflection" src={img(c)} alt=""/><img src={img(c)} alt={c.full} draggable={false}/></div>
 <div className="row heroActions"><button className="btn primary" onClick={()=>open('card',c)}><Layers/>View card</button><button className="btn glass" onClick={()=>open('studio',c)}><Box/>3D view</button></div></div>
 <div className="heroTools"><button className="circle" title={favorite===c.i?'Unpin car':'Pin car'} onClick={()=>setFavorite(favorite===c.i?null:c.i)}><Star fill={favorite===c.i?'var(--lime)':'none'} color={favorite===c.i?'var(--lime)':'currentColor'}/></button></div>
 {owned.length>1&&<div className="row carousel"><button aria-label="Previous car" onClick={()=>cycle(-1)}><ChevronLeft/></button>{owned.map((x,j)=><button key={j} aria-label={'Show '+x.full} onClick={()=>select(j)} className={c.i===x.i?'active':''}><i/></button>)}<button aria-label="Next car" onClick={()=>cycle(1)}><ChevronRight/></button></div>}
 </section>
}
function Tile({c,q,label,onClick,price,locked}){
 return <button className={'tile '+(locked?'locked':'')} style={{'--paint':c.color}} onClick={onClick}>
 <div className="inside"><div className="row spread"><Badge c={c}/><span className="serial">{locked?<LockKeyhole size={16}/>:q>1?'× '+q:'SD / 00'+(c.i+1)}</span></div>
 <div className="poster"><div className="ghost">{c.brand}</div><img loading="lazy" src={img(c)} alt=""/></div>
 <div className="tileInfo"><div className="mono">{c.year} · {c.brand}</div><h3>{c.name}</h3>
 <div className="row spread">{dx(price??c.price)}<span className="owner">{label}{label?<ChevronRight/>:<ArrowUpRight/>}</span></div></div></div>
 </button>
}
function HistoryList({db,user,inspectTx}){
 const rows=db.history.filter(x=>[x.from,x.to].includes(user))
 return <><h3>Recent MagicBlock Txns</h3>{db.pending&&<p>Confirming on MagicBlock…</p>}{!rows.length&&<p>Your scans, battles, rewards and trades will appear here.</p>}{rows.map(x=>{
 const gain=x.to===user
 const title=x.type==='battle'?(gain?'Won battle · ':'Lost battle · ')+cars[x.i]?.name+' vs '+(cars[x.oppCar]?.name||'Rival'):x.type==='reward'?'Challenge reward':(x.type==='spot'?'Spotted ':gain?'Sold ':'Bought ')+cars[x.i].full
 return <button key={x.sig} className="transaction txBtn" onClick={()=>inspectTx(x.sig,'er',{title})}><b>{title}<small>{new Date(x.time).toLocaleString()} · {short(x.sig)}</small></b><span>{x.price?(gain?'+':'−')+num(x.price)+' DX':'+1 card'}</span><ChevronRight size={15}/></button>
 })}</>
}
function Profile({db,user,switchTo,toast,nav,inspectTx,refresh}){
 const [status,set]=useState(''),[light,toggle]=useState(document.body.classList.contains('lightMode')),[credits,load]=useState([]),[serverInput,setServerInput]=useState(getSavedApiBase())
 useEffect(()=>{fetch('/licenses/models.json').then(r=>r.json()).then(load).catch(()=>{})},[])
 const p=db.players[user],account=db.cfg.users[user]
 async function verify(){
 set('Checking…')
 try{const {values}=await api('verify',{user});set(values.join()===[p.cash,...p.stock].join()?'All 8 balances match MagicBlock':'Balances differ. Refresh to check again.')}catch{set('Unable to verify. Retry shortly.')}
 }
 return <div className="profile"><div className="row spread"><h2>Profile</h2><button className="btn" aria-label="Toggle theme" onClick={()=>{localStorage.light=String(!light);document.body.classList.toggle('lightMode',!light);toggle(!light)}}>{light?<Moon/>:<Sun/>}</button></div>
 <div className="panel"><div className="mono">Local play profile</div><div className="row actions">{players.map(u=><button className={'btn '+(user===u?'primary':'')} key={u} onClick={()=>{switchTo(u);set('')}}>{names[u]}{u===user&&<Check/>}</button>)}</div>
 <p>Both profiles use server-managed devnet wallets. DX is a test credit with no cash value.</p>
 <h2>{dx(p.cash)}</h2><div className="row"><div className="dot"/>Solana devnet · MagicBlock ER</div>
 <button className="copy" onClick={async()=>{try{await navigator.clipboard.writeText(account.address);toast('Address copied')}catch{toast(account.address)}}}>{short(account.address)} <Copy size={16}/></button>
 <div className="row wrap">{link('Wallet',explorer(account.address,'devnet','address'))}<button className="inlineLink" onClick={()=>inspectTx(account.delegate,'devnet',{title:'DX Delegation to MagicBlock ER'})}>DX delegation <ChevronRight size={14}/></button></div>
 <div className="row actions"><button className="btn" onClick={verify}><ShieldCheck/>Verify balances</button><button className="btn primary" onClick={()=>nav('Txns')}><Activity/>All On-Chain Txns</button></div>{status&&<p role="status">{status}</p>}</div>
 <div className="panel"><HistoryList user={user} db={db} inspectTx={inspectTx}/></div>
 {isNativeApp()&&<details className="panel"><summary><span className="row" style={{display:'inline-flex',gap:8}}><Server size={15}/>Android backend connection</span></summary>
 <p style={{marginTop:10}}>Connected to <code>{getCurrentApiBase()}</code>. Leave blank for automatic emulator discovery (127.0.0.1 / 10.0.2.2:5213).</p>
 <div className="row" style={{gap:8,marginTop:8}}><input className="serverInput" placeholder="http://192.168.1.x:5213" value={serverInput} onChange={e=>setServerInput(e.target.value)}/><button className="btn compact primary" onClick={()=>{setSavedApiBase(serverInput);toast('Backend updated');refresh()}}>Save</button></div></details>}
 <details className="panel"><summary>Credits & technology</summary><p>Model editions and DX are SPL tokens on MagicBlock's ephemeral rollup. Listing terms, scans, and challenge progress are stored locally. Model numbers identify editions, not individual copies.</p>
 {credits.map(x=><p key={x.name}>{link(x.title,x.source)}<br/>{x.author.split(' (')[0]}</p>)}
 <p>{link('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/')} · Adapted lighting, materials, framing and renders. Brand names belong to their owners.</p>
 <p>{link('Holo Card Studio','https://github.com/Elijah-Lin-Dancer/Holo-Card-Studio')} · Adapted meshes and shaders · {link('MIT license','/licenses/Elijah-Lin-Dancer.license')}</p>
 <p>{link('Studio lighting','https://polyhaven.com/a/studio_small_09')} · Poly Haven CC0</p><p>{link('CLIP image recognition','https://huggingface.co/Xenova/clip-vit-base-patch32')}</p></details></div>
}
function Dialog({close,children,kind,busy}){
 const ref=useRef()
 useEffect(()=>{const el=ref.current;el.showModal();document.body.style.overflow='hidden';return()=>{el.close();document.body.style.overflow=''}},[])
 useEffect(()=>{ref.current.scrollTop=0},[kind])
 return <dialog ref={ref} aria-label={kind} className={kind} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}><div className="content"><button className="circle close" aria-label="Close" disabled={busy} onClick={close}><X/></button>{children}</div></dialog>
}
function App(){
 const [user,setUser]=useState(players.includes(localStorage.profile)?localStorage.profile:players[0]),[db,update]=useState(),[page,go]=useState(pageNow),[modal,show]=useState(),[busy,wait]=useState(false),[msg,say]=useState(''),[offline,off]=useState(false),[tab,setTab]=useState(0),[sort,order]=useState('Default'),[query,search]=useState(''),[price,input]=useState(''),[pins,pin]=useState(JSON.parse(localStorage.pins||'{}'))
 const timer=useRef(),version=useRef(0)
 function toast(v){clearTimeout(timer.current);say(v);timer.current=setTimeout(()=>say(''),3800)}
 async function refresh(){const n=++version.current;try{const data=await api('state');if(n===version.current){update(data);off(false)}}catch{off(true)}}
 useEffect(()=>{refresh();const id=setInterval(()=>{if(!document.hidden)refresh()},4500)
 const change=()=>{go(pageNow());show(null);setTab(0);search('');order('Default');window.scrollTo(0,0)}
 addEventListener('hashchange',change);return()=>{clearInterval(id);removeEventListener('hashchange',change)}},[])
 useEffect(()=>{
  const onBack=e=>{
   if(modal){e.preventDefault();show(null);return}
   if(page!=='Garage'){e.preventDefault();location.hash='Garage'}
  }
  document.addEventListener('streetdex:back',onBack)
  return()=>document.removeEventListener('streetdex:back',onBack)
 },[modal,page])
 function nav(name){location.hash=name}
 function open(kind,c,l,extra={}){input(String(c?.price||''));show({kind,c,l,...extra})}
 function inspectTx(txSig,txLayer='er',txMeta=null){show({kind:'tx',txSig,txLayer,txMeta})}
 const close=()=>{if(!busy){if(page==='Spot')history.back();else show(null)}}
 async function act(type,i,opts={}){
 if(busy)return null
 wait(true)
 try{const data=await api('action',{type,user,i,...opts});version.current++;update(data);off(false)
 if(page==='Spot'){history.replaceState(null,'','#Garage');go('Garage');setTab(0);search('');window.scrollTo(0,0)}
 if(type==='spot'||type==='buy')open('card',cars[i],null,{reveal:true})
 else if(type!=='battle')show(null)
 toast(({list:'Listed on the market',cancel:'Listing removed',sell:'Sold for '+num(offer(cars[i]))+' DX',reward:'Reward collected',spot:'Card collected',buy:'Purchase complete',battle:'Battle settled on MagicBlock ER'})[type]);navigator.vibrate?.(25)
 return data
 }catch(e){toast(e.message);refresh();return null}finally{wait(false)}
 }
 if(!db)return <div className="splash">{offline?<div style={{textAlign:'center',padding:24}}><p style={{marginBottom:14}}>Unable to reach StreetDex node ({getCurrentApiBase()||'localhost:5213'})</p><button className="btn primary" onClick={refresh}>Reconnect to StreetDex</button></div>:<LoaderCircle className="spin"/>}</div>
 const p=db.players[user],market=page==='Market',mine=db.listings.filter(l=>l.owner===user),owned=[2,0,1,3,4,5,6].map(i=>cars[i]).filter(c=>p.stock[c.i])
 const favorite=pins[user]
 owned.sort((a,b)=>Number(b.i===favorite)-Number(a.i===favorite))
 const total=cars.reduce((s,c)=>s+c.price*p.stock[c.i],0)
 const tabs=market?['Dealer','Collectors','My listings']:['Owned','All cars']
 let rows=market&&tab!==0?(tab===2?mine:db.listings.filter(l=>l.owner!==user)).map(l=>({c:cars[l.i],l})):(market||tab?cars:owned).map(c=>({c}))
 rows=rows.filter(({c})=>(c.full+' '+c.tier+' '+c.year).toLowerCase().includes(query.toLowerCase()))
 if(sort!=='Default')rows.sort((a,b)=>sort==='Year'?b.c.year-a.c.year:((a.l?.price??a.c.price)-(b.l?.price??b.c.price))*(sort==='Price ↑'?1:-1))
 const {kind,c,l,reveal,txSig,txLayer,txMeta}=modal||(page==='Spot'?{kind:'scan'}:{})
 const listed=mine.filter(v=>v.i===c?.i),avail=c?p.stock[c.i]-listed.length:0
 const dealer=market&&tab===0
 const status=<>{busy&&<div className="waiting"><LoaderCircle className="spin"/>Confirming on MagicBlock…</div>}{msg&&<div className="toast" role="status">{msg}</div>}</>
 return <><header><div className="frame row"><button className="logo" onClick={()=>nav('Garage')}><img src="/mark.svg"/>Street<span>Dex</span></button>
 <nav>{desktopTabs.map(x=><button className={page===x?'current':''} key={x} onClick={()=>nav(x)}>{x==='Txns'?'On-Chain':x}</button>)}</nav>
 <button className={'mobileGoalBtn '+(page==='Challenges'?'current':'')} aria-label="Goals" onClick={()=>nav('Challenges')}><Trophy size={18}/></button>
 <button className="balance" onClick={()=>open('wallet')}><Wallet/>{dx(p.cash)}</button>
 <button className={'avatar '+(page==='Profile'?'current':'')} aria-label="Profile" onClick={()=>nav('Profile')}>{names[user][0]}</button>
 <button className="btn primary scanBtn" onClick={()=>nav('Spot')}><ScanLine/>Spot a car</button></div></header>
 <main key={page} className="frame">
 {offline&&<p role="alert">Server offline · Reconnecting…</p>}
 {page==='Profile'?<Profile {...{user,db,toast,nav,inspectTx,refresh}} switchTo={u=>{localStorage.profile=u;setUser(u)}}/>:page==='Txns'?<ChainView {...{db,user,toast,inspectTx}} switchTo={u=>{localStorage.profile=u;setUser(u)}}/>:page==='Battle'?<BattleView {...{db,user,act,busy,inspectTx,nav}}/>:page==='Challenges'?<><div className="pageTop"><div className="mono accent">Series 01 · {p.claimed.length}/6 completed</div><h2>Challenges</h2></div>
 <div className="missions">{goals(p).map(([name,desc,n,max,g,i],j)=><section key={j} className="panel mission"><img src={img(cars[i],'side')}/><div className="mono accent">+{num(g)} DX</div><h3>{name}</h3><p>{desc}</p>
 <div className="row"><progress value={p.claimed.includes(j)?max:n} max={max}/><small>{p.claimed.includes(j)?max:Math.min(max,n)}/{max}</small></div><button className={'btn full '+(n>=max&&!p.claimed.includes(j)?'primary':'')} disabled={p.claimed.includes(j)||busy} onClick={()=>n>=max?act('reward',j):nav(j?'Market':'Spot')}>{p.claimed.includes(j)?'Claimed':n>=max?'Claim reward':j?'Explore market':'Spot a car'}<ChevronRight/></button></section>)}</div></>:<>
 {!market&&owned.length>0&&<Hero key={user+favorite} {...{owned,open,favorite}} setFavorite={v=>{const data={...pins,[user]:v};pin(data);localStorage.pins=JSON.stringify(data)}}/>}
 <div className={'heading '+(market?'marketTop':'')}><div className="row"><h2>{market?'Market':'My garage'}</h2>{!market&&<span className="counter">{owned.length} / 7</span>}</div>
 <div className="value">{market?'Buying power':'Garage value'} {dx(market?p.cash:total)}</div></div>
 <div className="toolbar"><div className="tabs">{tabs.map((x,j)=><button className={tab===j?'selected':''} onClick={()=>{setTab(j);search('')}} key={x}>{x}{market&&j===1&&db.listings.length>mine.length?' ('+(db.listings.length-mine.length)+')':''}</button>)}</div>
 <label className={'search '+(query?'filled':'')}><Search/><input aria-label="Search cars" placeholder="Search cars" value={query} onChange={e=>search(e.target.value)}/></label>
 <label className="sort"><ArrowDownUp/><span>{sort==='Default'?'Sort':sort}</span><ChevronDown/><select aria-label="Sort cars" value={sort} onChange={e=>order(e.target.value)}>{['Default','Price ↑','Price ↓','Year'].map(x=><option key={x}>{x}</option>)}</select></label></div>
 {rows.length?<div className="grid" key={tab+sort}>{rows.map(({c,l})=><Tile key={l?.id||c.id} locked={!market&&!p.stock[c.i]} c={c} q={!market?p.stock[c.i]:0} label={market?l?names[l.owner]:'Buy':mine.some(a=>a.i===c.i)?'Listed':''} onClick={()=>open('card',c,l)} price={l?.price}/>)}</div>:<div className="empty"><h3>{query?'No matching cars':market?(tab===1?'No collector offers':'No active listings'):'Your garage is empty'}</h3><p>{query?'Try another make, year or rarity.':market?'Open a car in your garage to list it for another collector.':'Spot your first car or buy one from the market.'}</p><button className="btn" onClick={()=>query?search(''):nav(market?'Garage':'Spot')}>{query?'Clear search':market?'Go to garage':'Spot a car'}</button></div>}
 </>}
 </main>
 <footer>{mobileTabs.map(([id,label,Icon])=><button aria-label={id} className={page===id?'current':''} key={id} onClick={()=>nav(id)}><Icon/><span>{label}</span></button>)}</footer>
 {kind?<Dialog {...{kind,busy,close}}><Suspense fallback={<div className="splash"><LoaderCircle className="spin"/></div>}>
 {kind==='tx'?<TxInspector sig={txSig} layer={txLayer} endpoint={db.endpoint} toast={toast} meta={txMeta}/>:kind==='wallet'?<><div className="mono accent">Devnet wallet · {names[user]}</div><h2>{dx(p.cash)}</h2><p>MagicBlock ER · Solana Devnet</p><div className="row actions" style={{marginBottom:14}}><button className="btn primary" onClick={()=>{show(null);nav('Txns')}}><Activity size={16}/>On-Chain Txns</button><button className="btn" onClick={()=>{show(null);nav('Profile')}}>Profile <ArrowRight size={15}/></button></div><HistoryList {...{db,user,inspectTx}}/></>:kind==='scan'?<Scan {...{user,act,api,p,busy}}/>:kind==='studio'?<><Studio c={c}/><button className="hint" onClick={()=>open('card',c,l)}><Layers size={16}/>View card</button></>:kind==='card'?<div className="details" style={{'--paint':c.color}}><Holo {...{c,reveal}}/>
 <div className="detailsInfo"><Badge c={c}/><h2>{c.full}</h2><div className="row spread"><div className="mono">{c.year} · {c.engine} · {c.series}</div><button className="btn compact" onClick={()=>open('studio',c,l)}><Box/>3D view</button></div>
 <div className="cardStatsRow">{[['SPD',c.stats.spd],['PWR',c.stats.pwr],['TRQ',c.stats.trq],['RAR',c.stats.rar]].map(([k,v])=><span key={k}><i>{k}</i><b>{v}</b></span>)}</div>
 <div className="row spread cost"><span>{l?'Listed by '+names[l.owner]:'Dealer price'}</span>{dx(l?.price??c.price)}</div>
 {p.stock[c.i]>0&&<p>{p.stock[c.i]} owned · {listed.length} listed</p>}
 {l?.owner===user?<button className="btn full" onClick={()=>act('cancel',c.i,{listing:l.id})}>Cancel listing</button>:l||dealer||!p.stock[c.i]?<button className="btn primary full" onClick={()=>open('buy',c,l)}>Buy for {dx(l?.price??c.price)}</button>:<>
 {avail>0&&<div className="row actions"><button className="btn primary" onClick={()=>open('list',c)}>List for sale</button><button className="btn" onClick={()=>open('sell',c)}>Sell now</button></div>}
 {listed.map(a=><button key={a.id} className="btn full" onClick={()=>act('cancel',c.i,{listing:a.id})}>Cancel {num(a.price)} DX listing</button>)}</>}
 <div className="row proof"><button className="inlineLink" onClick={()=>inspectTx(db.cfg.series[c.id].creation,'devnet',{title:'Created '+c.full+' SPL Mint'})}>Model mint tx</button><button className="inlineLink" onClick={()=>inspectTx(db.cfg.series[c.id].users[user].delegate,'devnet',{title:'Delegated '+c.full+' to MagicBlock ER'})}>ER delegation</button>{link('Explorer',explorerUrl(db.cfg.series[c.id].mint,'devnet',db.endpoint,'address'))}</div></div></div>:
 <div className="confirm"><div className="mono accent">{kind==='list'?'Collector listing':'MagicBlock · Devnet'}</div><h2>{kind==='buy'?'Confirm purchase':kind==='list'?'List for sale':'Sell to dealer'}</h2><img src={img(c)}/><h3>{c.full}</h3>
 {kind==='list'?<><p>Other local collectors can buy this copy. Cancel at any time before a sale.</p><label>Asking price in DX<input autoFocus type="number" min="1" max="100000" step="1" value={price} onChange={e=>input(e.target.value)}/></label></>:<><p>{kind==='sell'?'Instant offer · 80% of dealer price':'Buying from '+(l?names[l.owner]:'the dealer')}</p><div className="row spread cost"><span>{kind==='buy'?'You pay':'You receive'}</span>{dx(kind==='sell'?offer(c):l?.price??c.price)}</div><p>Available · {num(p.cash)} DX</p></>}
 <button className="btn primary full" disabled={busy||kind==='list'&&(!Number.isSafeInteger(+price)||+price<1||+price>100000)||kind==='buy'&&p.cash<(l?.price??c.price)} onClick={()=>act(kind,c.i,{listing:l?.id,price:l?.price??+price})}>{kind==='list'?'Publish listing':kind==='sell'?'Confirm sale':p.cash<(l?.price??c.price)?'Insufficient DX':'Confirm purchase'}</button><button className="hint" onClick={()=>open('card',c,l)}>Back to card</button></div>}
 </Suspense>{status}</Dialog>:status}</>
}
document.body.classList.toggle('lightMode',localStorage.light==='true')
createRoot(document.querySelector('#root')).render(<App/>)
