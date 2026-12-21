import {cars,typeBonus} from './catalog.js'
export const players=['collector1','collector2']
export const names={collector1:'Apex',collector2:'Drift',authority:'StreetDex'}
export const num=n=>n.toLocaleString('en-US')
export const offer=c=>Math.floor(c.price*.8)
export const BATTLE_STATS=['spd','pwr','trq','rar']
export function resolveBattle(myCar,oppCar,moves=[],specialRound=-1){
 const a=cars[myCar],b=cars[oppCar]
 const advA=typeBonus(a.series,b.series)
 const advB=typeBonus(b.series,a.series)
 const oppOrder=[b.stats.moveStat,'spd','pwr','trq','rar'].filter((v,idx,arr)=>arr.indexOf(v)===idx)
 let hpA=100,hpB=100
 const rounds=[]
 for(let r=0;r<3;r++){
  const statA=BATTLE_STATS.includes(moves[r])?moves[r]:BATTLE_STATS[r%4]
  const statB=oppOrder[r%oppOrder.length]
  const useSpecA=r===specialRound
  const useSpecB=r===1
  const atkA=a.stats[statA]+(advA>0?advA:0)+(useSpecA?10:0)
  const atkB=b.stats[statB]+(advB>0?advB:0)+(useSpecB?8:0)
  const dmgToB=Math.max(12,Math.min(48,Math.round(24+(atkA-b.stats[statA])*.85+(useSpecA?9:0)+(advA>0?5:0))))
  const dmgToA=Math.max(10,Math.min(46,Math.round(22+(atkB-a.stats[statB])*.85+(useSpecB?7:0)+(advB>0?5:0))))
  hpB=Math.max(0,hpB-dmgToB)
  hpA=Math.max(0,hpA-dmgToA)
  rounds.push({round:r+1,statA,statB,useSpecA,useSpecB,atkA,atkB,dmgToB,dmgToA,hpA,hpB})
 }
 const playerWon=hpA!==hpB?hpA>hpB:(a.stats.rar+advA)>=(b.stats.rar+advB)
 return {playerWon,hpA,hpB,advA,advB,rounds}
}
export function goals(p){
 const owned=cars.filter(c=>p.stock[c.i]>0)
 return [
 ['First sighting','Collect a car with the scanner.',p.scans.length,1,400,4],
 ['World tour','Own cars from four countries.',new Set(owned.map(c=>c.country)).size,4,800,0],
 ['Market maker','Complete two purchases or sales.',p.trades,2,500,1],
 ['German engineering','Collect both BMW models.',owned.filter(c=>c.brand==='BMW').length,2,600,6],
 ['Arena champion','Win a car card battle in the Arena.',p.wins||0,1,750,5],
 ['Full grid','Own all seven models at once.',owned.length,7,2000,2]
 ]
}
export function plan(db,{user:u,type:t,i,price,listing,oppCar,wager,moves,specialRound,vrfResult},picks){
 const p=db.players[u],c=cars[i],D='authority'
 const check=(ok,msg)=>{if(!ok)throw Error(msg)}
 check(players.includes(u)&&Number.isInteger(i)&&c,'Invalid request')
 const available=(player,j)=>db.players[player].stock[j]-db.listings.filter(l=>l.owner===player&&l.i===j).length
 const row={user:u,type:t,i,time:Date.now(),price:0}
 if(t==='list'){
 check(available(u,i)>0,'No available copies')
 check(Number.isSafeInteger(price)&&price>=1&&price<=100000,'Enter 1 to 100,000 DX')
 db.listings.push({owner:u,i,price,id:crypto.randomUUID(),time:row.time})
 return
 }
 if(t==='cancel'){
 check(db.listings.some(l=>l.id===listing&&l.owner===u),'Listing unavailable')
 db.listings=db.listings.filter(l=>l.id!==listing)
 return
 }
 if(t==='battle'){
 const opp=players.find(x=>x!==u)
 const oppObj=db.players[opp]
 check(p.stock[i]>0,'You do not own this car card')
 check(Number.isInteger(oppCar)&&cars[oppCar]&&oppObj.stock[oppCar]>0,'Opponent card unavailable')
 check(Number.isSafeInteger(wager)&&wager>=50&&wager<=2500,'Wager must be 50 to 2,500 DX')
 check(p.cash>=wager,'Insufficient DX for wager')
 check(oppObj.cash>=wager,names[opp]+' has insufficient DX for this wager')
 const res=resolveBattle(i,oppCar,Array.isArray(moves)?moves:[],Number.isInteger(specialRound)?specialRound:-1)
 const playerWon=vrfResult?vrfResult.winner===0:res.playerWon
 const winner=playerWon?u:opp
 const loser=playerWon?opp:u
 db.players[loser].cash-=wager
 db.players[winner].cash+=wager
 db.players[winner].wins=(db.players[winner].wins||0)+1
 db.players[u].battles=(db.players[u].battles||0)+1
 db.players[opp].battles=(db.players[opp].battles||0)+1
 db.history.unshift({
  ...row,price:wager,from:loser,to:winner,oppCar,winner,loser,
  hpA:res.hpA,hpB:res.hpB,advA:res.advA,
  ...(vrfResult?{vrfSig:vrfResult.requestSig,vrfAccount:vrfResult.account,vrfRandomness:vrfResult.randomness,critA:vrfResult.critA,critB:vrfResult.critB}:{})
 })
 return [loser,winner,wager,null]
 }
 let from=D,to=u,asset
 if(t==='reward'){
 const g=goals(p)[i]
 check(g&&g[2]>=g[3]&&!p.claimed.includes(i),'Reward unavailable')
 p.claimed.push(i);row.price=g[4]
 }else{
 let seller=D,buyer=u
 if(t==='spot'){
 check(picks?.includes(i)&&!p.scans.includes(i),'Scan again or choose an unclaimed model')
 p.scans.push(i)
 }else if(t==='sell'){
 check(available(u,i)>0,'Cancel the listing first')
 seller=u;buyer=D;row.price=offer(c)
 }else if(t==='buy'){
 row.price=c.price
 if(listing){
 const l=db.listings.find(l=>l.id===listing&&l.i===i)
 check(l&&l.owner!==u&&l.price===price,'Listing has changed')
 seller=l.owner;row.price=l.price
 db.listings=db.listings.filter(x=>x.id!==listing)
 }
 }else throw Error('Unknown action')
 if(t!=='spot'){from=buyer;to=seller}
 asset={owner:seller,target:buyer,id:c.id}
 if(seller!==D){check(available(seller,i)>0,'Sold out');db.players[seller].stock[i]--}
 if(buyer!==D)db.players[buyer].stock[i]++
 if(t!=='spot')for(const who of [seller,buyer])if(who!==D)db.players[who].trades++
 }
 if(from!==D){check(db.players[from].cash>=row.price,'Insufficient DX');db.players[from].cash-=row.price}
 if(to!==D)db.players[to].cash+=row.price
 db.history.unshift({...row,from,to})
 return [from,to,row.price,asset]
}
