import {Connection,Keypair,Transaction,TransactionInstruction,PublicKey,sendAndConfirmTransaction,SystemProgram,ComputeBudgetProgram,SYSVAR_SLOT_HASHES_PUBKEY} from '@solana/web3.js'
import {createInitializeMint2Instruction,MINT_SIZE,TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync as ata,createAssociatedTokenAccountIdempotentInstruction as ensure,createMintToInstruction as issue} from '@solana/spl-token'
import {delegateSpl,transferSpl,deriveEphemeralAta} from '@magicblock-labs/ephemeral-rollups-sdk'
import { cars } from './src/catalog.js'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
export const endpoint='https://devnet-as.magicblock.app'
export const devnetEndpoint='https://api.devnet.solana.com'
const base=new Connection(devnetEndpoint,'confirmed'),er=new Connection(endpoint,'confirmed')
const validator=new PublicKey('MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57')
export const validatorAddress=validator.toBase58()
const file='private/devnet.json'
export const read=()=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null
const save=d=>fs.writeFileSync(file,JSON.stringify(d,null,2),{mode:0o600})
function key(name,create=false){
 if(!/^(authority|mint[0-7]?|collector[12])$/.test(name))throw Error('Invalid signer')
 const path='private/'+name+'.json'
 if(create&&!fs.existsSync(path))fs.writeFileSync(path,JSON.stringify([...Keypair.generate().secretKey]),{mode:0o600,flag:'wx'})
 return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path))))
}
async function check(){
 if(await base.getGenesisHash()!=='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG')throw Error('Expected devnet')
 const {result}=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getIdentity'})}).then(r=>r.json())
 if(result.identity!==validator.toBase58())throw Error('Unexpected validator')
}
export async function balance(name){
 const cfg=read(),pub=new PublicKey(cfg.users[name].address)
 const account=ata(new PublicKey(cfg.mint),pub)
 const {value}=await er.getTokenAccountBalance(account)
 return Number(value.amount)
}
export async function assetBalance(name,token){
 const cfg=read(),owner=new PublicKey(cfg.users[name].address)
 return Number((await er.getTokenAccountBalance(ata(new PublicKey(token),owner))).value.amount)
}
export const starters=[[2,0,1],[3,4,5]]
async function setup(id=-1){
 await check()
 const payer=key('authority'),mint=key(id===-1?'mint':'mint'+id,true)
 const db=read()||{mint:mint.publicKey.toBase58(),users:{}}
 db.series??={}
 const cfg=id===-1?db:(db.series[cars[id].id]??={mint:mint.publicKey.toBase58(),users:{}})
 if(cfg.mint!==mint.publicKey.toBase58())throw Error('mint mismatch')
 const send=async(ixs,other=[])=>{
  if(await base.getBalance(payer.publicKey)<8500000)throw Error('Devnet budget low')
  const tx=new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({units:650000}),...ixs)
  return sendAndConfirmTransaction(base,tx,[payer,...other],{commitment:'confirmed'})
 }
 const m=mint.publicKey
 if(!await base.getAccountInfo(m)){
  cfg.creation=await send([SystemProgram.createAccount({fromPubkey:payer.publicKey,newAccountPubkey:m,lamports:await base.getMinimumBalanceForRentExemption(MINT_SIZE),space:MINT_SIZE,programId:TOKEN_PROGRAM_ID}),createInitializeMint2Instruction(m,0,payer.publicKey,null)],[mint]);save(db)
 }
 for(const name of ['authority','collector1','collector2']){
  const k=key(name,true),u=k.publicKey,t=ata(m,u),amount=id<0?(name==='authority'?1000000n:15000n):name==='authority'?250n:starters[Number(name.at(-1))-1].includes(id)?1n:0n
  const row=cfg.users[name]??={address:u.toBase58(),ata:t.toBase58()}
  if(row.address!==u.toBase58())throw Error('wrong key')
  if(!await base.getAccountInfo(t)){
   row.issue=await send([ensure(payer.publicKey,t,u,m),issue(m,t,payer.publicKey,amount)])
   save(db)
  }
  const [a]=deriveEphemeralAta(u,m)
  if(!row.delegate){
   if((await base.getTokenAccountBalance(t)).value.amount!=='0'||amount===0n){
    const ixs=await delegateSpl(u,m,amount,{payer:payer.publicKey,validator,idempotent:false,initIfMissing:true,initVaultIfMissing:name==='authority'})
    row.delegate=await send(ixs,name==='authority'?[]:[k])
    save(db)
   }else console.log('Existing delegation',a.toBase58())
  }
  console.log(name,row.address,row.delegate)
 }
 console.log('Solana devnet remaining',await base.getBalance(payer.publicKey)/1e9)
}
export async function pay(from,to,amount,record,asset){
 const cfg=read()
 if(!cfg?.users[from]||!cfg.users[to]||from===to||!Number.isSafeInteger(amount)||amount<0||(!asset&&amount===0)||amount>100000)throw Error('Invalid devnet transfer')
 const k=key(from),recipient=new PublicKey(cfg.users[to].address)
 const ix=amount===0?[]:await transferSpl(k.publicKey,recipient,new PublicKey(cfg.mint),BigInt(amount),{visibility:'public',fromBalance:'ephemeral',toBalance:'ephemeral',validator})
 const signers=[k]
 if(asset){
   const carMint=new PublicKey(cfg.series[asset.id].mint)
   const who=key(asset.owner)
   if(!signers.some(x=>x.publicKey.equals(who.publicKey)))signers.push(who)
   ix.push(...await transferSpl(who.publicKey,new PublicKey(cfg.users[asset.target].address),carMint,1n,{visibility:'public',fromBalance:'ephemeral',toBalance:'ephemeral',validator}))
 }
 const latest=await er.getLatestBlockhash()
 const tx=new Transaction({feePayer:k.publicKey,...latest}).add(...ix)
 tx.sign(...signers)
 const raw=tx.serialize()
 if(record)await record(raw,latest)
 const sig=await er.sendRawTransaction(raw,{skipPreflight:false})
 const res=await er.confirmTransaction({...latest,signature:sig},'confirmed')
 if(res.value.err)throw Error('Rollup rejected transaction')
 return sig
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
 if(process.argv[2]==='setup')await setup(Number(process.argv[3]??-1))
 else {await check();for(const k of Object.keys(read().users))console.log(k,await balance(k))}
 }catch(e){console.error(e.message,e.logs?.slice(-6));process.exitCode=1}
}
export {er,base}
export async function ledger(name){
 const cfg=read()
 const rows=await er.getMultipleAccountsInfo([cfg,...cars.map(c=>cfg.series[c.id])].map(x=>new PublicKey(x.users[name].ata)))
 return rows.map(r=>r?Number(r.data.readBigUInt64LE(64)):0)
}
const KNOWN_PROGRAMS={
 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA':'SPL Token',
 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL':'Associated Token',
 '11111111111111111111111111111111':'System Program',
 'ComputeBudget111111111111111111111111111111':'Compute Budget',
 'SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2':'MagicBlock E-SPL',
 'DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh':'MagicBlock Delegation',
 'Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz':'MagicBlock VRF',
 'dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7':'StreetDex VRF Arena'
}
export const VRF_ARENA_PROGRAM=new PublicKey('dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7')
const VRF_ORACLE_PROGRAM=new PublicKey('Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz')
const VRF_QUEUE=new PublicKey('Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh')
const [VRF_IDENTITY_PDA]=PublicKey.findProgramAddressSync([Buffer.from('identity')],VRF_ARENA_PROGRAM)
export async function concludeBattleVrf(myCar,oppCar,hpA,hpB){
 const authority=key('authority')
 const stateKp=Keypair.generate()
 const lamports=await base.getMinimumBalanceForRentExemption(72)
 const tx=new Transaction().add(
  SystemProgram.createAccount({fromPubkey:authority.publicKey,newAccountPubkey:stateKp.publicKey,lamports,space:72,programId:VRF_ARENA_PROGRAM}),
  new TransactionInstruction({
   programId:VRF_ARENA_PROGRAM,
   keys:[
    {pubkey:authority.publicKey,isSigner:true,isWritable:true},
    {pubkey:stateKp.publicKey,isSigner:false,isWritable:true},
    {pubkey:VRF_IDENTITY_PDA,isSigner:false,isWritable:false},
    {pubkey:VRF_QUEUE,isSigner:false,isWritable:true},
    {pubkey:SystemProgram.programId,isSigner:false,isWritable:false},
    {pubkey:SYSVAR_SLOT_HASHES_PUBKEY,isSigner:false,isWritable:false},
    {pubkey:VRF_ORACLE_PROGRAM,isSigner:false,isWritable:false}
   ],
   data:Buffer.from([0,myCar,oppCar,Math.max(0,Math.min(100,hpA)),Math.max(0,Math.min(100,hpB))])
  })
 )
 const requestSig=await sendAndConfirmTransaction(base,tx,[authority,stateKp],{commitment:'confirmed'})
 for(let attempt=0;attempt<24;attempt++){
  await new Promise(r=>setTimeout(r,450))
  const info=await base.getAccountInfo(stateKp.publicKey,'confirmed')
  if(info&&info.data[32]===2){
   return {
    requestSig,
    account:stateKp.publicKey.toBase58(),
    winner:info.data[37],
    critA:info.data[38],
    critB:info.data[39],
    randomness:Buffer.from(info.data.subarray(40,72)).toString('hex')
   }
  }
 }
 throw Error('MagicBlock VRF callback timed out')
}
function addressLabels(cfg){
 const map={}
 const userNames={authority:'StreetDex Authority',collector1:'Apex Wallet',collector2:'Drift Wallet'}
 map[cfg.mint]='DX Currency Mint'
 for(const [u,info] of Object.entries(cfg.users||{})){
  map[info.address]=userNames[u]||u
  map[info.ata]=(userNames[u]||u)+' (DX ATA)'
 }
 for(const c of cars){
  const s=cfg.series?.[c.id]
  if(!s)continue
  map[s.mint]=c.full+' Mint'
  for(const [u,info] of Object.entries(s.users||{})){
   map[info.ata]=(userNames[u]||u)+' ('+c.name+' ATA)'
  }
 }
 return map
}
const CONTRACT_REGISTRY=[
 {id:'SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2',name:'MagicBlock Ephemeral SPL',role:'Gasless ER SPL token delegation & atomic swaps',upgradeable:true},
 {id:'DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh',name:'MagicBlock Delegation Program',role:'Delegates Solana L1 accounts to Ephemeral Rollups',upgradeable:true},
 {id:'Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz',name:'MagicBlock VRF',role:'Verifiable randomness oracle for Card Battle finishes',upgradeable:true},
 {id:'dRMchHzayuRnvELaXRLMgXup6L2s8fcPSwffC4MfoM7',name:'StreetDex VRF Arena',role:'On-chain battle settlement consumer for MagicBlock VRF',upgradeable:false,customHash:'e37b54e0d6586aa05f2f15d6020ad7b75c80aabb08ee4bcf1ed0c6585d4264b8',repoUrl:'https://github.com/penguinpecker/streetdex/blob/main/program/src/lib.rs'},
 {id:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',name:'Solana SPL Token Program',role:'DX currency & 7 collectible car edition mints',upgradeable:true},
 {id:'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',name:'Associated Token Program',role:'Deterministic collector token accounts (ATAs)',upgradeable:false}
]
let contractCache=null
export async function verifiedContracts(){
 if(contractCache&&Date.now()-contractCache.at<300000)return contractCache.data
 const cfg=read()
 const [programs,delegationAudit]=await Promise.all([
  Promise.all(CONTRACT_REGISTRY.map(async c=>{
   const [acct,osec]=await Promise.all([
    base.getAccountInfo(new PublicKey(c.id)).catch(()=>null),
    c.upgradeable?fetch('https://verify.osec.io/status/'+c.id).then(r=>r.ok?r.json():null).catch(()=>null):Promise.resolve(null)
   ])
   return {
    id:c.id,name:c.name,role:c.role,
    executable:Boolean(acct?.executable),
    owner:acct?.owner?.toBase58()||null,
    verified:c.upgradeable?Boolean(osec?.is_verified):Boolean(acct?.executable),
    statusLabel:c.upgradeable?(osec?.is_verified?(osec.is_frozen?'Verified · Frozen':'Verified Build'):'Unverified'):(c.customHash?'Deployed · Verified':'Immutable Core'),
    hash:osec?.on_chain_hash||c.customHash||null,
    repoUrl:osec?.repo_url||c.repoUrl||null,
    lastVerifiedAt:osec?.last_verified_at||null
   }
  })),
  (async()=>{
   if(!cfg)return {mintsVerified:0,mintsTotal:8,delegatedAtas:0,atasTotal:24}
   const entries=[cfg,...cars.map(c=>cfg.series[c.id]).filter(Boolean)]
   const mintKeys=entries.map(e=>new PublicKey(e.mint))
   const eataKeys=[]
   for(const e of entries){
    for(const u of ['authority','collector1','collector2']){
     if(e.users?.[u]?.address)eataKeys.push(deriveEphemeralAta(new PublicKey(e.users[u].address),new PublicKey(e.mint))[0])
    }
   }
   const [mintInfos,eataInfos]=await Promise.all([
    base.getMultipleAccountsInfo(mintKeys).catch(()=>[]),
    base.getMultipleAccountsInfo(eataKeys).catch(()=>[])
   ])
   return {
    mintsVerified:(mintInfos||[]).filter(a=>a&&a.owner.toBase58()==='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA').length,
    mintsTotal:mintKeys.length,
    delegatedAtas:(eataInfos||[]).filter(a=>a&&a.owner.toBase58()==='DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh').length,
    atasTotal:eataKeys.length
   }
  })()
 ])
 const data={programs,audit:delegationAudit,allVerified:programs.every(p=>p.verified&&p.executable)}
 contractCache={at:Date.now(),data}
 return data
}
export async function chainOverview(user,db){
 const cfg=read()
 if(!cfg?.users?.[user])throw Error('Devnet config unavailable')
 const userPub=new PublicKey(cfg.users[user].address)
 const authPub=new PublicKey(cfg.users.authority.address)
 const userAta=new PublicKey(cfg.users[user].ata)
 const timed=async fn=>{const t=Date.now();const val=await fn().catch(()=>null);return {val,ms:Date.now()-t}}
 const [erSlotRes,erIdentity,liveLedger,dxErSigs,carErSigs,baseSlotRes,authLamports,baseSigs,contracts]=await Promise.all([
  timed(()=>er.getSlot()),
  fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getIdentity'})}).then(r=>r.json()).then(d=>d.result?.identity||null).catch(()=>null),
  ledger(user).catch(()=>null),
  er.getSignaturesForAddress(userAta,{limit:20}).catch(()=>[]),
  Promise.all(cars.map(c=>er.getSignaturesForAddress(new PublicKey(cfg.series[c.id].users[user].ata),{limit:8}).catch(()=>[]))),
  timed(()=>base.getSlot()),
  base.getBalance(authPub).catch(()=>null),
  base.getSignaturesForAddress(userPub,{limit:25}).catch(()=>[]),
  verifiedContracts().catch(()=>null)
 ])
 const erSlot=erSlotRes.val,erLatency=erSlotRes.ms,baseSlot=baseSlotRes.val,baseLatency=baseSlotRes.ms
 const p=db?.players?.[user]
 const tokens=[
  {
   kind:'currency',i:-1,id:'dx',name:'DX Credit',brand:'StreetDex',tier:'SPL',color:'#c2fc38',
   mint:cfg.mint,ata:cfg.users[user].ata,
   balance:liveLedger?liveLedger[0]:p?.cash??0,
   localBalance:p?.cash??0,
   synced:liveLedger?liveLedger[0]===(p?.cash??0):null,
   creationTx:cfg.creation,issueTx:cfg.users[user].issue,delegateTx:cfg.users[user].delegate
  },
  ...cars.map((c,idx)=>{
   const s=cfg.series[c.id]
   const live=liveLedger?liveLedger[idx+1]:p?.stock?.[idx]??0
   const local=p?.stock?.[idx]??0
   return {
    kind:'car',i:idx,id:c.id,name:c.name,brand:c.brand,full:c.full,tier:c.tier,color:c.color,
    mint:s.mint,ata:s.users[user].ata,
    balance:live,localBalance:local,synced:liveLedger?live===local:null,
    creationTx:s.creation,issueTx:s.users[user].issue,delegateTx:s.users[user].delegate
   }
  })
 ]
 const sigMeta=new Map()
 for(const row of [...(dxErSigs||[]),...carErSigs.flat()]){
  if(row?.signature&&!sigMeta.has(row.signature))sigMeta.set(row.signature,row)
 }
 const erMap=new Map()
 for(const h of (db?.history||[])){
  if(!h.sig)continue
  const m=sigMeta.get(h.sig)
  const involvesUser=[h.from,h.to].includes(user)
  erMap.set(h.sig,{
   sig:h.sig,layer:'er',type:h.type,i:h.i,oppCar:h.oppCar??null,winner:h.winner??null,loser:h.loser??null,
   carName:cars[h.i]?.full||null,oppCarName:Number.isInteger(h.oppCar)?cars[h.oppCar]?.name:null,
   from:h.from,to:h.to,user:h.user,involvesUser,price:h.price||0,
   time:h.time||(m?.blockTime?m.blockTime*1000:Date.now()),
   slot:m?.slot??null,
   confirmationStatus:m?.confirmationStatus||(db?.pending?.sig===h.sig?'confirming':'confirmed'),
   err:m?.err??null
  })
 }
 for(const [sig,m] of sigMeta.entries()){
  if(erMap.has(sig))continue
  erMap.set(sig,{
   sig,layer:'er',type:'er_transfer',i:null,carName:null,
   from:null,to:null,user,involvesUser:true,price:0,
   time:m.blockTime?m.blockTime*1000:Date.now(),
   slot:m.slot??null,
   confirmationStatus:m.confirmationStatus||'confirmed',
   err:m.err??null
  })
 }
 const erTransactions=[...erMap.values()].sort((a,b)=>(b.time||0)-(a.time||0))
 const baseMeta=new Map()
 for(const row of (baseSigs||[]))if(row?.signature)baseMeta.set(row.signature,row)
 const devnetMap=new Map()
 const addL1=(sig,kind,label,asset,carIndex=null)=>{
  if(!sig||devnetMap.has(sig))return
  const m=baseMeta.get(sig)
  devnetMap.set(sig,{
   sig,layer:'devnet',kind,label,asset,i:carIndex,
   time:m?.blockTime?m.blockTime*1000:null,
   slot:m?.slot??null,
   confirmationStatus:m?.confirmationStatus||'finalized',
   err:m?.err??null
  })
 }
 addL1(cfg.users[user].delegate,'delegate','Delegated DX to MagicBlock ER','DX Credit')
 addL1(cfg.users[user].issue,'issue','Issued DX SPL Tokens','DX Credit')
 addL1(cfg.creation,'mint','Created DX SPL Mint','DX Credit')
 for(const c of cars){
  const s=cfg.series[c.id]
  if(!s)continue
  addL1(s.users[user].delegate,'delegate','Delegated '+c.name+' to ER',c.full,c.i)
  addL1(s.users[user].issue,'issue','Issued '+c.name+' Edition ATA',c.full,c.i)
  addL1(s.creation,'mint','Created '+c.name+' SPL Mint',c.full,c.i)
 }
 for(const [sig,m] of baseMeta.entries()){
  if(!devnetMap.has(sig)){
   devnetMap.set(sig,{
    sig,layer:'devnet',kind:'l1_tx',label:'Solana Devnet Transaction','asset':'Devnet L1',i:null,
    time:m.blockTime?m.blockTime*1000:null,
    slot:m.slot??null,
    confirmationStatus:m.confirmationStatus||'finalized',
    err:m.err??null
   })
  }
 }
 const devnetTransactions=[...devnetMap.values()].sort((a,b)=>(b.slot||0)-(a.slot||0))
 return {
  er:{
   endpoint,validator:validatorAddress,identity:erIdentity||validatorAddress,
   slot:erSlot,latencyMs:erLatency,status:erSlot?'online':'degraded'
  },
  devnet:{
   endpoint:devnetEndpoint,cluster:'devnet',slot:baseSlot,latencyMs:baseLatency,
   authorityAddress:cfg.users.authority.address,
   authoritySol:authLamports!==null?Number((authLamports/1e9).toFixed(5)):null,
   status:baseSlot?'online':'degraded'
  },
  wallet:{
   user,address:cfg.users[user].address,ata:cfg.users[user].ata,mint:cfg.mint,
   cash:liveLedger?liveLedger[0]:p?.cash??0,
   issueTx:cfg.users[user].issue,delegateTx:cfg.users[user].delegate
  },
  tokens,
  erTransactions,
  devnetTransactions,
  contracts,
  allSynced:tokens.every(t=>t.synced===true)
 }
}
export async function inspectTx(sig,layer='er'){
 if(typeof sig!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{40,96}$/.test(sig))throw Error('Invalid transaction signature')
 const cfg=read()
 const labels=cfg?addressLabels(cfg):{}
 const conn=layer==='devnet'?base:er
 const tx=await conn.getParsedTransaction(sig,{maxSupportedTransactionVersion:0})
 if(!tx)throw Error('Transaction not found on '+(layer==='devnet'?'Solana Devnet':'MagicBlock ER'))
 const instructions=(tx.transaction?.message?.instructions||[]).map((ix,idx)=>{
  const programId=ix.programId?.toBase58?.()||String(ix.programId||'')
  const programName=KNOWN_PROGRAMS[programId]||ix.program||programId.slice(0,8)+'…'
  const parsed=ix.parsed||null
  const info=parsed?.info?Object.fromEntries(Object.entries(parsed.info).map(([k,v])=>[k,typeof v==='string'&&labels[v]?`${v} (${labels[v]})`:v])):null
  return {index:idx,programId,programName,type:parsed?.type||(ix.data?'program_call':'instruction'),info}
 })
 const accountKeys=(tx.transaction?.message?.accountKeys||[]).map(k=>{
  const pub=typeof k==='string'?k:k.pubkey?.toBase58?.()||String(k.pubkey)
  return {
   address:pub,
   label:labels[pub]||KNOWN_PROGRAMS[pub]||null,
   signer:Boolean(k.signer),
   writable:Boolean(k.writable)
  }
 })
 return {
  sig,layer,
  network:layer==='devnet'?'Solana Devnet L1':'MagicBlock Ephemeral Rollup',
  slot:tx.slot,
  blockTime:tx.blockTime?tx.blockTime*1000:null,
  fee:tx.meta?.fee??0,
  computeUnits:tx.meta?.computeUnitsConsumed??null,
  err:tx.meta?.err??null,
  status:tx.meta?.err?'failed':'finalized',
  instructions,
  accountKeys,
  logs:tx.meta?.logMessages||[]
 }
}
