import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
export async function carScene(canvas,car){
 const renderer=new T.WebGLRenderer({canvas,antialias:innerWidth>700,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
 renderer.outputColorSpace=T.SRGBColorSpace
 renderer.toneMapping=T.ACESFilmicToneMapping
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(25,2,.05,100)
 const [gltf,hdr]=await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/cars/'+car.id+'.glb'),new HDRLoader().loadAsync('/studio.hdr')])
 const obj=gltf.scene
 hdr.mapping=T.EquirectangularReflectionMapping;scene.environment=hdr;scene.environmentIntensity=.8
 obj.traverse(o=>{
  const m=o.material
  if(!m?.color)return
  if(car.i===2&&m.name.includes('Wheel1A')){
    m.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
     if (diffuseColor.g > max(diffuseColor.r,diffuseColor.b)*2.0) {
       diffuseColor.rgb=vec3(0.048,0.052,0.060);
     }`)
    }
  }
  if(car.i===5&&m.name==='Body.002'){m.color.set('#ed1912');m.metalness=.36;m.roughness=.23}
  if((/paint/i.test(m.name) && [0,2,4].includes(car.i)) || (m.name==='Meshpart3Mtl' && car.i===3)){
    m.color.set(['#358aca',null,'#bdff02','#e62116','#fc6618'][car.i])
    m.roughness=.24;m.metalness=.52
  }
 })
 let box=new T.Box3().setFromObject(obj),s=box.getSize(new T.Vector3()),c=box.getCenter(new T.Vector3()),fac=(car.i===6?8:4)/Math.max(s.x,s.z)
 if(car.i===6)c.z=0;obj.position.sub(c);const carRoot=new T.Group();carRoot.add(obj);carRoot.scale.setScalar(fac)
 carRoot.rotation.y=(s.x>s.z?Math.PI/2:0)+([0,0,0,0,0,0][car.i]||0)*Math.PI
 const pivot=new T.Group();pivot.add(carRoot);scene.add(pivot)
 const sun=new T.DirectionalLight(0xffffff,.78);sun.position.set(-4,5,3);scene.add(sun)
 const rim=new T.DirectionalLight(0xe9f2ff,1.3);rim.position.set(4,3,-6);scene.add(rim)
 scene.add(new T.HemisphereLight(0xffffff,0xd4d5dc,.36))
 const draw=(yaw=-.96,angle=.17,zoom=1)=>{
 const w=canvas.width,h=canvas.height
 if(renderer.getSize(new T.Vector2()).x!==w)renderer.setSize(w,h,false)
 camera.aspect=w/h;camera.updateProjectionMatrix()
 const distance=Math.max(5.2,11.15/camera.aspect)/zoom
 camera.position.set(0,Math.sin(angle)*distance,Math.cos(angle)*distance);camera.lookAt(0,0,0)
 pivot.rotation.y=yaw;renderer.toneMappingExposure=.75;renderer.render(scene,camera)
 }
 return {obj,scene,draw,s,renderer,dispose(){obj.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();for(const m of [o.material].flat()){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose()}});hdr.dispose();renderer.dispose()}}
}
