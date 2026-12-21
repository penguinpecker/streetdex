import React,{useEffect,useRef,useState} from 'react'
import {Camera,ImagePlus,ScanLine,Check,ChevronRight,RotateCcw} from 'lucide-react'
import {cars} from './catalog'
export default function Scan({p,user,api,act,busy}){
 const [photo,preview]=useState(''),[selected,choose]=useState(),[res,result]=useState(),[camera,enable]=useState('off'),[error,warn]=useState(''),file=useRef(),video=useRef(),stream=useRef(),mounted=useRef(true)
 const stop=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null}
 useEffect(()=>()=>{mounted.current=false;stop()},[])
 async function start(){
 try{enable('loading');warn('')
 const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
 if(!mounted.current){s.getTracks().forEach(t=>t.stop());return}
 stream.current=s;video.current.srcObject=s;await video.current.play();enable('on')
 }catch{enable('off');warn('Camera unavailable. Upload a photo or try a sample.')}
 }
 async function scan(src){
 warn('');result(null);choose(undefined)
 try{
 let img=video.current
 if(src){img=new Image();img.src=src;await img.decode()}
 const canvas=document.createElement('canvas'),w=img.naturalWidth||img.videoWidth,h=img.naturalHeight||img.videoHeight
 if(!w)throw Error('No image found')
 const k=Math.min(1,1280/Math.max(w,h));canvas.width=w*k;canvas.height=h*k
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#555966';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
 const data=canvas.toDataURL('image/jpeg',.9)
 preview(data);stop();enable('off')
 const r=await api('scan',{user,photo:data.split(',')[1]})
 result(r);if(r.car)choose(r.picks[0])
 else warn('No car detected. Try a clearer photo with the full car in view.')
 }catch(e){warn(e.message);result({})}finally{if(src?.startsWith('blob:'))URL.revokeObjectURL(src)}
 }
 return <div className="scanner"><div className="mono accent">StreetDex vision</div><h2>Spot a car</h2>
 <div className="finder"><video ref={video} playsInline muted hidden={camera!=='on'}/>{photo?<img src={photo}/>:camera!=='on'&&<><ScanLine size={42}/><b>{camera==='loading'?'Waiting for camera…':'Frame the entire car'}</b></>}
 {photo&&!res&&<div className="analyze">Identifying model…</div>}</div>
 {error&&<p role="alert">{error}</p>}
 {photo?<>{res?.car&&<><p>Confirm the closest match. Predictions cover seven models and may be wrong.</p>
 {res.picks.map(i=><button key={i} className={'match row '+(selected===i?'chosen':'')} onClick={()=>choose(i)}><img src={'/images/'+i+'side.webp'}/><b>{cars[i].full}</b>{p.scans.includes(i)?<small>Claimed</small>:selected===i?<Check/>:<ChevronRight/>}</button>)}
 </>}
 {res&&<div className="row actions"><button className="btn" onClick={()=>{preview('');warn('')}}><RotateCcw/> Retake</button>{res.car&&<button className="btn primary" disabled={busy||p.scans.includes(selected)} onClick={()=>act('spot',selected,{ticket:res.ticket})}>{p.scans.includes(selected)?'Already claimed':'Collect card'}</button>}</div>}</>:<>
 <div className="row actions"><button className="btn primary" disabled={camera==='loading'} onClick={()=>camera==='on'?scan():start()}><Camera/>{camera==='on'?'Capture':'Camera'}</button><button className="btn" onClick={()=>file.current.click()}><ImagePlus/>Upload</button></div>
 <input hidden ref={file} type="file" accept="image/*" onChange={e=>{if(e.target.files[0])scan(URL.createObjectURL(e.target.files[0]));e.target.value=''}}/>
 <p>Try a sample</p><div className="samples">{[6,4,3,5,2,0,1].map(i=><button key={i} title={cars[i].full} onClick={()=>scan('/images/'+i+'spot.webp')}><img src={'/images/'+i+'spot.webp'}/>{p.scans.includes(i)&&<Check/>}</button>)}</div>
 <p>Images are processed locally and discarded. One free claim per model per profile, including samples.</p>
 </>}</div>
}
