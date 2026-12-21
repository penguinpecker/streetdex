import http from 'node:http'
import fs from 'node:fs'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import bs58 from 'bs58'
import {Transaction} from '@solana/web3.js'
import {read,pay,er,ledger,endpoint,devnetEndpoint,validatorAddress,chainOverview,inspectTx,concludeBattleVrf} from './chain.mjs'
import {players,plan,resolveBattle} from './src/rules.js'
const port=Number(process.env.PORT||5213),file='private/state.db',cfg=read()
const save=x=>{fs.writeFileSync(file+'.tmp',JSON.stringify(x),{mode:0o600});fs.renameSync(file+'.tmp',file)}
let db=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{players:{},history:[],listings:[]}
for(const name of players)if(!db.players[name]){
 const [cash,...stock]=await ledger(name)
 db.players[name]={cash,stock,scans:[],claimed:[],trades:0};save(db)
}
const view=()=>({...db,pending:db.pending?.sig,cfg,endpoint,devnetEndpoint,validatorAddress})
async function settle(){
 if(!db.pending)return
 const {next,sig,lastValidBlockHeight}=db.pending
 const {value:[result]}=await er.getSignatureStatuses([sig],{searchTransactionHistory:true})
 if(result&&!result.err&&['confirmed','finalized'].includes(result.confirmationStatus)){save(next);db=next;return}
 if(result?.err||(!result&&await er.getBlockHeight()>lastValidBlockHeight)){
 const matches=async state=>(await Promise.all(players.map(async name=>{
 const p=state.players[name];return String(await ledger(name))===String([p.cash,...p.stock])
 }))).every(Boolean)
 if(await matches(next))db=next
 else if(await matches(db))delete db.pending
 save(db)
 }
}
const tickets=new Map()
let worker,queue=[]
function vision(data){
 if(!worker){
 worker=spawn('.venv/bin/python',['-u','vision.py'],{stdio:['pipe','pipe','inherit']})
 createInterface({input:worker.stdout}).on('line',l=>queue.shift()?.(JSON.parse(l)))
 worker.on('error',()=>{});worker.stdin.on('error',()=>{})
 worker.on('close',()=>{worker=null;queue.splice(0).forEach(fn=>fn({error:'Scanner unavailable'}))})
 }
 if(queue.length>4)throw Error('Scanner busy')
 return new Promise((ok,fail)=>{
 const timeout=setTimeout(()=>{worker?.kill();fail(Error('Scanner timed out'))},30000)
 queue.push(r=>{clearTimeout(timeout);ok(r)})
 worker.stdin.write(data+'\n')
 })
}
async function act(body){
 await settle()
 if(db.pending)throw Error('A transfer is still confirming')
 const next=structuredClone(db),ticket=tickets.get(body.ticket)
 let actionBody=body
 if(body.type==='battle'){
  plan(structuredClone(db),body,null)
  const preview=resolveBattle(body.i,body.oppCar,Array.isArray(body.moves)?body.moves:[],Number.isInteger(body.specialRound)?body.specialRound:-1)
  const vrfResult=await concludeBattleVrf(body.i,body.oppCar,preview.hpA,preview.hpB)
  actionBody={...body,vrfResult}
 }
 const args=plan(next,actionBody,ticket?.user===body.user&&ticket.exp>Date.now()?ticket.picks:null)
 if(args){
 const [from,to,amount,asset]=args
 try{
 await pay(from,to,amount,(raw,latest)=>{
 const sig=bs58.encode(Transaction.from(raw).signature)
 next.history[0].sig=sig
 const current={...db,pending:{sig,next,...latest}}
 save(current);db=current
 },asset)
 }catch(e){
 console.error(e.message)
 const sig=next.history[0].sig
 if(!sig)throw Error('MagicBlock unavailable. Please retry.')
 await settle().catch(()=>{})
 if(db.history[0]?.sig!==sig)throw Error(db.pending?'Waiting for confirmation. Check activity.':'Transfer failed. Please retry.')
 }
 if(body.type==='spot')tickets.delete(body.ticket)
 }
 save(next);db=next
 return view()
}
const chainCache=new Map()
let last=Promise.resolve()
function serial(fn){const r=last.then(fn);last=r.catch(()=>{});return r}
const types={html:'text/html',css:'text/css',js:'text/javascript',woff2:'font/woff2',woff:'font/woff',webp:'image/webp',svg:'image/svg+xml',glb:'model/gltf-binary',json:'application/json',hdr:'application/octet-stream'}
const allowedOrigin=o=>!o||/^(https?|capacitor):\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(o)
http.createServer(async(req,res)=>{
 const origin=req.headers.origin||''
 const parsedUrl=new URL(req.url,'http://localhost')
 const url=parsedUrl.pathname
 if(origin&&allowedOrigin(origin)){
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Vary','Origin')
  res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers','Content-Type')
 }
 if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
 const send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
 res.setHeader('X-Frame-Options','DENY')
 if(origin&&!allowedOrigin(origin))return send({},403)
 try{
 if(url==='/api/state'){if(db.pending)await serial(settle).catch(()=>{});return send(view())}
 if(url==='/api/chain'){
  const u=parsedUrl.searchParams.get('user')||players[0]
  if(!players.includes(u))return send({error:'Unknown profile'},400)
  if(db.pending)await serial(settle).catch(()=>{})
  const fresh=parsedUrl.searchParams.get('fresh')==='1'
  const cached=chainCache.get(u)
  if(!fresh&&cached&&Date.now()-cached.at<6000)return send(cached.data)
  const data=await chainOverview(u,db)
  chainCache.set(u,{at:Date.now(),data})
  return send(data)
 }
 if(url==='/api/tx'){
  const sig=parsedUrl.searchParams.get('sig')||''
  const layer=parsedUrl.searchParams.get('layer')==='devnet'?'devnet':'er'
  return send(await inspectTx(sig,layer))
 }
 if(url.startsWith('/api/')){
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return send({},403)
 let data=''
 for await(const chunk of req){data+=chunk;if(data.length>3200000)return send({error:'Photo too large'},413)}
 const body=JSON.parse(data)
 if(!players.includes(body.user))return send({},400)
 if(url==='/api/scan'){
 if(typeof body.photo!=='string'||!/^[A-Za-z0-9+/=]+$/.test(body.photo))throw Error('Invalid photo')
 const r=await vision(body.photo)
 if(r.car){r.ticket=crypto.randomUUID();for(const [k,v] of tickets)if(v.exp<Date.now())tickets.delete(k);tickets.set(r.ticket,{user:body.user,picks:r.picks,exp:Date.now()+600000})}
 return send(r)
 }
 if(url==='/api/action'){const out=await serial(()=>act(body));chainCache.clear();return send(out)}
 if(url==='/api/verify')return send({values:await ledger(body.user)})
 return send({},404)
 }
 const path='dist'+(url==='/'?'/index.html':url)
 if(!/^dist\/[\w/.-]+$/.test(path)||path.includes('..')||!fs.statSync(path,{throwIfNoEntry:false})?.isFile())return send({},404)
 res.writeHead(200,{'Content-Type':types[path.split('.').pop()]||'text/plain','Cache-Control':url.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache'})
 fs.createReadStream(path).pipe(res)
 }catch(e){send({error:e.message.slice(0,160)},400)}
}).listen(port,'0.0.0.0',()=>console.log('StreetDex http://0.0.0.0:'+port))

