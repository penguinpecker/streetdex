const STATS={
 ford_gt40:{spd:92,pwr:88,trq:86,rar:95,move:'Le Mans Slipstream',moveStat:'spd'},
 'bmw-m4':{spd:87,pwr:84,trq:86,rar:78,move:'M-TwinPower Launch',moveStat:'trq'},
 bugatti_bolide_2024:{spd:99,pwr:99,trq:95,rar:99,move:'W16 Aero Surge',moveStat:'pwr'},
 lancia_037_stradale_1978:{spd:85,pwr:81,trq:91,rar:88,move:'Group B Hairpin Drift',moveStat:'trq'},
 dodge_challenger_rt:{spd:82,pwr:87,trq:89,rar:76,move:'HEMI Redline Burnout',moveStat:'pwr'},
 ferrari_599:{spd:94,pwr:92,trq:88,rar:93,move:'V12 Scuderia Overdrive',moveStat:'spd'},
 bmw_x6m:{spd:84,pwr:88,trq:90,rar:83,move:'Twin-Turbo Apex Push',moveStat:'trq'}
}
export const TYPE_ADVANTAGE={
 Track:['Muscle','SUV'],
 Rally:['Track','Grand tourer'],
 Street:['Rally','Le Mans'],
 Muscle:['Street','Grand tourer'],
 SUV:['Muscle','Rally'],
 'Le Mans':['Track','SUV'],
 'Grand tourer':['Le Mans','Street']
}
export function typeBonus(attackerSeries,defenderSeries){
 if(TYPE_ADVANTAGE[attackerSeries]?.includes(defenderSeries))return 8
 if(TYPE_ADVANTAGE[defenderSeries]?.includes(attackerSeries))return -6
 return 0
}
export const cars=[
['ford_gt40','Ford','GT40 Mk II','1966','Legendary',4850,'#ff9543','US','V8','Le Mans','vecarz'],
['bmw-m4','BMW','M4 Competition','2021','Rare',1350,'#63bcff','DE','I6','Street','𝙎𝙍𝙏 𝙋𝙚𝙧𝙛𝙤𝙢𝙖𝙣𝙘𝙚™'],
['bugatti_bolide_2024','Bugatti','Bolide','2024','Mythic',9250,'#f379ff','FR','W16','Track','vecarz'],
['lancia_037_stradale_1978','Lancia','037 Stradale','1982','Epic',2470,'#ac99ff','IT','I4','Rally','vecarz'],
['dodge_challenger_rt','Dodge','Challenger R/T','2015','Rare',1200,'#63bcff','US','V8','Muscle','vecarz'],
['ferrari_599','Ferrari','599 GTO','2010','Legendary',5350,'#ff9543','IT','V12','Grand tourer','Black Snow'],
['bmw_x6m','BMW','X6 M Competition','2020','Epic',2900,'#ac99ff','DE','V8','SUV','vecarz']
].map(([id,brand,name,year,tier,price,color,country,engine,series,artist],i)=>({
 id,brand,name,year,tier,price,color,country,engine,series,artist,i,full:brand+' '+name,
 stats:STATS[id]
}))
export const getCar=id=>cars.find(x=>x.id===id)
