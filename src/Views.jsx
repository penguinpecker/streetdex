import React,{useState,useRef,useEffect} from 'react'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {carScene} from './car'
import {vertex,fragment,edgeFragment,backFragment} from './foil'
import {Rotate3d,ZoomIn,ZoomOut,RefreshCcw,Pause,Play} from 'lucide-react'
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp=(x,m,M)=>Math.min(M,Math.max(m,x))
function paint(c,img){
 const ink='#101218',white='#fafcfe',layers=[]
 function layer(){
 const el=document.createElement('canvas');el.width=1024;el.height=1536
 layers.push(new T.CanvasTexture(el));return el.getContext('2d')
 }
 const bg=layer(),fg=layer(),txt=layer(),line=layer(),back=layer()
 const text=(ctx,value,x,y,size,color=white,large=false,w=874)=>{
 ctx.fillStyle=color;ctx.font=large?'italic 800 '+size+'px "Barlow Condensed"':'700 '+size+'px monospace'
 ctx.fillText(value.toUpperCase(),x,y,w)
 }
 function rect(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
 const g=bg.createLinearGradient(0,0,460,1536)
 ;['#151527',c.color,'#fafaf9',c.color,ink,'#070812'].forEach((v,i)=>g.addColorStop([0,.25,.42,.55,.73,1][i],v))
 rect(bg,0,0,1024,1536,g)
 bg.save();bg.transform(1,0,-.42,1,0,0)
 for(let i=0;i<1700;i+=32)rect(bg,i,0,9,1536,'#ffffff16')
 rect(bg,880,0,250,1536,'#ffffff25');bg.restore()
 text(bg,c.country,15,888,724,'#ffffff38',true,1000)
 const h=978*img.height/img.width
 fg.shadowColor='#000c';fg.shadowBlur=28;fg.shadowOffsetY=40
 fg.drawImage(img,23,778-h/2,978,h)
 rect(line,0,0,1024,1536,'#eeeeee')
 for(let ctx of [txt,back]){
 ctx.strokeStyle=white;ctx.lineWidth=4;ctx.strokeRect(32,32,960,1472)
 text(ctx,'StreetDex',76,135,76,white,true)
 text(ctx,'SD  /  00'+(c.i+1),720,128,35)
 rect(ctx,78,174,870,3,'#ffffffa8')
 }
 text(txt,c.brand,72,286,68,ink,true)
 text(txt,c.name,58,465,202,ink,true,902)
 rect(txt,78,1074,868,3,'#fff8')
 for(let [j,[label,v]] of [['YEAR',c.year],['ENGINE',c.engine],['CLASS',c.series]].entries()){
 text(txt,label,80+j*266,1155,32,'#ddd')
 text(txt,v,76+j*266,1256,88,white,true,j===2?330:236)
 }
 rect(txt,78,1314,868,3,'#fff8')
 text(txt,c.tier,75,1430,82,c.color,true);text(txt,'SERIES  01',694,1420,40)
 text(back,c.brand,72,385,180,c.color,true)
 text(back,c.name,73,490,96,white,true)
 back.drawImage(img,95,600,830,h*.85)
 for(let [j,v] of ['Origin      '+c.country,'Engine      '+c.engine,'Year        '+c.year,'Finish      '+c.tier+' foil'].entries()){
 text(back,v,86,1090+j*96,46);rect(back,86,1112+j*96,848,2,'#fff7')
 }
 return layers
}
// A few Android emulator drivers advertise WebGL 2 but return empty frames.
let supported
function has3D(){
 if(supported!==undefined)return supported
 try{
 const test=document.createElement('canvas')
 test.width=test.height=2
 const gl=test.getContext('webgl2',{antialias:false})
 const ext=gl.getExtension('WEBGL_debug_renderer_info')
 const emulated=ext&&/Android Emulator|SwiftShader/.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))&&/Android/.test(navigator.userAgent)
 gl.clearColor(1,0,1,1);gl.clear(gl.COLOR_BUFFER_BIT)
 const px=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
 supported=!emulated&&px.join()==='255,0,255,255'
 gl.getExtension('WEBGL_lose_context')?.loseContext()
 }catch{supported=false}
 return supported
}
function Printed({c,reveal}){
 const [back,toggle]=useState(false),front=useRef(),rear=useRef()
 useEffect(()=>{
 let dead=false
 const img=new Image();img.src='/images/'+c.i+'hero.webp'
 Promise.all([img.decode(),document.fonts.ready]).then(()=>{
 if(dead)return
 const textures=paint(c,img)
 for(const [can,ids] of [[front.current,[0,1,2]],[rear.current,[4]]]){
 const ctx=can.getContext('2d')
 ctx.fillStyle='#111522';ctx.fillRect(0,0,1024,1536)
 for(const id of ids)ctx.drawImage(textures[id].image,0,0)
 }
 textures.forEach(t=>t.dispose())
 })
 return()=>{dead=true}
 },[c])
 const flip=()=>toggle(v=>!v)
 return <div className="holo"><button className="flip" aria-label="Flip card" onClick={flip}><div className={'printed '+(reveal?'newPrint':'')} style={{transform:back?'rotateY(180deg)':'rotateY(0deg)'}}><canvas ref={front} width={1024} height={1536}/><canvas ref={rear} width={1024} height={1536}/></div></button><button className="hint" onClick={flip}><RefreshCcw size={14}/> Tap to flip</button></div>
}
export function Holo({c,reveal}){
 const ref=useRef(),tilt=useRef({x:0,y:0,flip:0}),[ready,set]=useState(false),[failed,fail]=useState(false)
 useEffect(()=>{
 if(!has3D()){fail(true);return}
 let cleanup,dead=false
 ;(async()=>{
 const img=new Image();img.src='/images/'+c.i+'hero.webp'
 const [{scene:root}]=await Promise.all([new GLTFLoader().loadAsync('/cards/card-'+(c.i%2?'tram':'aurora')+'.glb'),img.decode(),document.fonts.ready])
 if(dead)return
 const renderer=new T.WebGLRenderer({canvas:ref.current,antialias:innerWidth>700,alpha:true,preserveDrawingBuffer:true})
 renderer.setSize(innerWidth>700?784:448,innerWidth>700?1092:624,false)
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-3.69,3.69,5.14,-5.14,.1,100)
 cam.position.z=20;scene.add(root)
 const layers=paint(c,img)
 const [tBackground,tSubject,tText,tLine,tBack]=layers
 const uniforms=Object.fromEntries(Object.entries({tBackground,tSubject,tText,tLine,tBack,uScale:1,uDepth:.28,uBgDepth:-.13,uSafeScale:1,uSafeOffset:new T.Vector2(),uFoil:.65,uTime:0,uView:new T.Vector3(0,0,1)}).map(([k,value])=>[k,{value}]))
 root.traverse(o=>{
 if(!o.isMesh)return
 const n=o.material.name;o.material.dispose()
 o.material=n==='web_gold'?new T.MeshBasicMaterial({color:0xe8e1c6}):new T.ShaderMaterial({vertexShader:vertex,fragmentShader:n==='web_front'?fragment:n==='web_back'?backFragment:edgeFragment,uniforms})
 })
 const start=performance.now(),less=reduced()
 if(reveal&&!less)root.rotation.y=-Math.PI
 let raf,last=0
 function frame(now){
 if(dead)return
 raf=requestAnimationFrame(frame)
 if(now-last<24)return
 const dt=Math.min(60,now-last)/1000,t=(now-start)/1000,k=less?1:1-Math.exp(-11*dt),p=tilt.current;last=now
 root.rotation.y+=(p.flip+(less?0:p.x*.36+Math.sin(t*1.6)*.105)-root.rotation.y)*k
 root.rotation.x+=((less?0:-p.y*.26+.055*Math.sin(t*2))-root.rotation.x)*k
 root.updateMatrixWorld()
 uniforms.uView.value.copy(cam.position).applyMatrix4(root.matrixWorld.clone().invert()).normalize()
 uniforms.uTime.value=less?0:t
 renderer.render(scene,cam)
 if(less)cancelAnimationFrame(raf)
 }
 tilt.current.redraw=()=>{if(less)frame(performance.now()+32)}
 cleanup=()=>{cancelAnimationFrame(raf);layers.forEach(t=>t.dispose());root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});renderer.dispose()}
 frame(start);set(true)
 })().catch(()=>{if(!dead)fail(true)})
 return ()=>{dead=true;cleanup?.()}
 },[c])
 if(failed)return <Printed {...{c,reveal}}/>
 function flip(){tilt.current.flip=tilt.current.flip?0:Math.PI;tilt.current.redraw?.()}
 return <div className="holo"><button aria-label="Flip card" className="flip" onClick={flip} onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect();tilt.current.x=(e.clientX-b.left)/b.width*2-1;tilt.current.y=(e.clientY-b.top)/b.height*2-1}} onPointerLeave={()=>Object.assign(tilt.current,{x:0,y:0})}>
 <canvas ref={ref} style={{opacity:+ready}}/>{!ready&&<img className="fallback" src={'/images/'+c.i+'hero.webp'}/>}</button>
 {!failed?<button className="hint" onClick={flip}><RefreshCcw size={14}/> Tap to flip</button>:<small>3D card unavailable · WebGL required</small>}</div>
}
async function turntable(canvas,c){
 const img=new Image();img.src='/images/'+c.i+'turn.webp';await img.decode()
 const ctx=canvas.getContext('2d')
 let previous
 return {draw(yaw,angle,zoom){
 const index=(Math.round((yaw+.96)*18/Math.PI)%36+36)%36
 if(previous===index+':'+zoom)return
 previous=index+':'+zoom
 const w=canvas.width,h=canvas.height
 ctx.clearRect(0,0,w,h)
 ctx.drawImage(img,(index%6)*672,Math.floor(index/6)*336,672,336,(1-zoom)*w/2,(1-zoom)*h/2,w*zoom,h*zoom)
 },dispose(){img.src=''}}
}
export function Studio({c}){
 const ref=useRef(),model=useRef({yaw:-.96,angle:.17,zoom:1,play:!reduced(),dirty:true}),[ready,set]=useState(0),[auto,toggle]=useState(model.current.play)
 const m=model.current
 function play(v){toggle(v);m.play=v}
 useEffect(()=>{
 let dead=false,raf,view,last=0
 const load=has3D()?carScene:turntable
 load(ref.current,c).then(a=>{
 if(dead)return a.dispose()
 view=a
 function paint(now){
 raf=requestAnimationFrame(paint)
 if((!m.play&&!m.dirty)||now-last<31)return
 if(m.play)m.yaw+=.00034*Math.min(65,now-last)
 last=now;a.draw(m.yaw,m.angle,m.zoom);m.dirty=false
 }
 paint(performance.now());set(1)
 }).catch(()=>set(-1))
 return()=>{dead=true;cancelAnimationFrame(raf);view?.dispose()}
 },[c])
 const zoom=n=>{m.zoom=clamp(m.zoom+n,.8,1.65);m.dirty=true}
 return <div className="studio">
 <div className="mono">{c.brand} / {c.year}</div><h2>{c.name}</h2>
 <div className="turn"><canvas width={innerWidth>700?1440:800} height={innerWidth>700?720:400} ref={ref} style={{opacity:ready===1?1:0}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);m.p=[e.clientX,e.clientY];play(false)}} onPointerMove={e=>{if(!m.p)return;m.yaw+=(e.clientX-m.p[0])*.012;m.angle=clamp(m.angle+(e.clientY-m.p[1])*.009,.02,1.34);m.p=[e.clientX,e.clientY];m.dirty=true}} onLostPointerCapture={()=>{m.p=null}}/>
 {ready!==1&&<img className="fallback" src={'/images/'+c.i+'hero.webp'}/>}</div>
 <p>{ready===1?(has3D()?'Drag to rotate and tilt':'Drag to rotate · 360° preview'):ready===0?'Loading 3D model…':'3D unavailable · WebGL required'}</p>
 <div className="row center">{[[ZoomOut,'Zoom out',()=>zoom(-.15)],[auto?Pause:Play,'Toggle rotation',()=>play(!auto)],[ZoomIn,'Zoom in',()=>zoom(.15)],[Rotate3d,'Reset view',()=>Object.assign(m,{yaw:-.96,angle:.17,zoom:1,dirty:true})]].map(([Icon,title,fn])=><button key={title} className="btn" aria-label={title} onClick={fn} disabled={ready!==1}><Icon/></button>)}</div></div>
}

