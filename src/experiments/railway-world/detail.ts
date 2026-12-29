import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {paint} from './morning'
export function toolkit(){
 const cube=new T.BoxGeometry(),round=new RoundedBoxGeometry(1,1,1,1,.14),ball=new T.SphereGeometry(.5,9,7),wheel=new T.CylinderGeometry(.5,.5,1,16).rotateX(Math.PI/2)
 const steel=new T.MeshStandardMaterial({metalness:.79,roughness:.28,envMapIntensity:.64}),matte=new T.MeshLambertMaterial()
 const lit=new T.MeshBasicMaterial({toneMapped:false}),glass=new T.MeshStandardMaterial({metalness:.32,roughness:.14,transparent:true,opacity:.53,depthWrite:false,envMapIntensity:1.8})
 const hoop=new T.TorusGeometry(.056,.011,4,12)
 function parts(){
 const elements=new Map<T.Material,Map<T.BufferGeometry,{matrix:T.Matrix4,color:number}[]>>()
 const group=new T.Group()
 function add(x:number,y:number,z:number,w:number,h:number,d:number,color:number,mat:T.Material=matte,geometry:T.BufferGeometry=cube,tilt=0,yaw=0){
 const shapes=elements.get(mat)??new Map()
 elements.set(mat,shapes)
 const entries=shapes.get(geometry)??[]
 shapes.set(geometry,entries)
 const matrix=new T.Matrix4().makeRotationFromEuler(new T.Euler(0,yaw,tilt,'YXZ')).scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
 entries.push({matrix,color})
 }
 function finish(){
 for(const [mat,shapes] of elements)for(const [geo,entries] of shapes){
 const mesh=new T.InstancedMesh(geo,mat,entries.length)
 entries.forEach((e,i)=>{mesh.setMatrixAt(i,e.matrix);mesh.setColorAt(i,new T.Color(e.color))})
 mesh.castShadow=mat!==glass&&mat!==lit;mesh.receiveShadow=mat!==lit
 group.add(mesh)
 }
 return group
 }
 return {add,finish,group}
 }
 function sign(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
 const map=paint(768,192,draw)
 return new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide}))
 }
 return {cube,round,ball,wheel,hoop,steel,matte,glass,lit,parts,sign}
}
export type Kit=ReturnType<typeof toolkit>
