import * as T from 'three'
import type {Kit} from './detail'
import type {Run} from './engine'
const skin=0xdaa079,shoe=0x292731
// A foot is stationary for the stance half of a stride.
function step(phase:number){
 const u=phase-Math.floor(phase)
 return u<.5?[-u*1.16+.29,0]:[.29-u*1.16+1.16*(.5-.5*Math.cos((u-.5)*Math.PI*2)),.11*Math.sin((u-.5)*Math.PI*2)]
}
function passenger(kit:Kit,jacket:number,seated=false){
 const {parts,ball,round}=kit
 const {add,finish}=parts()
 const root=new T.Group()
 add(0,1.195,0,.267,.632,.43,jacket,kit.matte,round)
 add(0,1.456,0,.24,.189,.439,jacket,kit.matte,ball)
 add(.043,1.61,0,.195,.259,.185,skin,kit.matte,ball)
 add(.012,1.687,0,.229,.187,.206,0x302729,kit.matte,ball)
 add(.128,1.598,0,.049,.046,.037,skin,kit.matte,ball)
 add(0,1.51,0,.128,.119,.123,skin,kit.matte,ball)
 add(.008,1.48,0,.254,.044,.29,0xeae6da,kit.matte,round)
 if(!seated)add(-.184,1.235,0,.157,.49,.33,0x463d40,kit.matte,round)
 const body=finish()
 root.add(body)
 const legs=[-1,1].map(side=>{
 const limb=(a:number,b:number,c:number,color:number)=>{
 const mesh=new T.Mesh(round,new T.MeshLambertMaterial({color}))
 mesh.scale.set(a,b,c);mesh.castShadow=true;root.add(mesh);return mesh
 }
 const thigh=limb(.17,.46,.155,0x344054),shin=limb(.129,.448,.129,0x2e3744),foot=limb(.245,.092,.117,shoe)
 const arm=parts()
 arm.add(0,-.264,0,.118,.57,.128,jacket,kit.matte,round)
 arm.add(.014,-.582,0,.08,.137,.095,skin,kit.matte,ball)
 if(side===1&&!seated){
 arm.add(0,-.68,0,.045,.16,.041,shoe)
 arm.add(0,-.86,0,.39,.285,.136,0x704f3d,kit.matte,round)
 }
 const hand=arm.finish();root.add(hand)
 return (phase:number,walk:boolean,hip:number)=>{
 const [dx,dy]=walk?step(phase+(side===1?.5:0)):[0,0]
 const x=seated?.427:dx,y=.099+dy,z=side*.096
 const angle=Math.atan2(x,hip-y)
 const bend=Math.acos(Math.min(1,Math.hypot(x,hip-y)/.864))
 thigh.rotation.z=angle+bend;shin.rotation.z=angle-bend
 thigh.position.set(.216*Math.sin(angle+bend),hip-.216*Math.cos(angle+bend),z)
 shin.position.set(x-.216*Math.sin(angle-bend),y+.216*Math.cos(angle-bend),z)
 foot.position.set(x+.047,y-.043,z)
 hand.position.set(0,hip+.51,side*.229)
 hand.rotation.z=seated?.81:-dx*1.13
 }
 })
 return {root,pose(distance:number,walking:boolean){
 const phase=distance/1.16
 const hip=seated?.54:walking?.894-.023*Math.cos(phase*4*Math.PI):.94
 body.position.y=hip-.94
 for(const leg of legs)leg(phase,walking,hip)
 }}
}
export function commuters(kit:Kit,world:T.Group){
 const people=[0x263344,0xba854d,0x404b5c,0xb0a698,0x2e5961,0x93433a].map((color,i)=>{
 const p=passenger(kit,color,i===2)
 world.add(p.root);return p
 })
 function place(i:number,x:number,z:number,yaw:number,d=0,walking=false){
 const p=people[i]
 p.root.position.set(x,1.046,z);p.root.rotation.y=yaw;p.pose(d,walking)
 }
 place(0,3924,-8.89,1.43)
 place(1,3943,-6.26,-1.2)
 place(2,3950,-7.25,-Math.PI/2)
 return (run:Run,time:number)=>{
 const local=run.trains.find(t=>t.s.waitFor)!
 const arrival=run.events.find(e=>e.station===2&&e.id===local.s.id&&e.kind==='着')!.time
 const depart=run.events.find(e=>e.station===2&&e.id===local.s.id&&e.kind==='発')!.time
 const d=(time*1.16)%160
 place(3,3916+(d<80?d:160-d),-6.62,d<80?0:Math.PI,d,true)
 for(const n of [0,1]){
 const progress=Math.min(3.1,Math.max(0,(time-arrival-(n?4.5:1.5))*1.16))
 people[n+4].root.visible=n?time<depart&&progress<3.1:time>=arrival+1.5&&time<depart
 place(n+4,n?3936:3944,n?-8.78-progress:-11.87+progress,n?Math.PI/2:-Math.PI/2,progress,progress>0&&progress<3.1)
 }
 }
}
