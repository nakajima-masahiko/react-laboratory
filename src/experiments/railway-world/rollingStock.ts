import * as T from 'three'
import type {Kit} from './detail'
const dark=0x202932,rubber=0x121d29,metal=0x9fa9b0
export function coach(kit:Kit,fast:boolean,index:number,up:boolean,quality:number){
const {parts,round,cube,steel,ball,glass,matte,lit,wheel,hoop}=kit
const root=new T.Group(),end=index===0?1:index===3?-1:0
const stripe=fast?0xe0411d:0x008d85
const {add,finish,group}=parts(),fine=parts(),inside=parts()
add(0,.85,0,19.54,.42,2.82,metal,steel,round)
add(0,3.4,0,19.59,.46,2.86,metal,steel,round)
add(0,3.19,0,19.5,.25,2.84,metal,steel)
add(0,1.06,0,19.5,.06,2.8,0x917966)
add(0,3.03,0,19.36,.06,2.6,0xffdfb9,lit)
for(const side of [-1,1]){
const z=side*1.405
for(let x=-8;x<=8;x+=4){
 for(const y of [1.12,1.18,1.7,1.74,1.78])fine.add(x,y,side*1.45,2.46,.013,.023,0x84929b,steel)
 add(x,1.47,z,2.5,.88,.082,metal,steel)
 add(x,1.5,side*1.452,2.51,.29,.024,stripe)
 add(x,1.29,side*1.452,2.51,.057,.023,stripe)
 add(x,2.98,z,2.5,.26,.086,metal,steel)
 for(const k of [-1,1]){
 add(x+k*1.19,2.34,z,.13,1.13,.087,dark,matte,round)
 add(x+k*1.235,2.1,side*1.451,.025,2.12,.02,metal,steel)
 }
 add(x,2.37,z,2.28,.99,.036,0x517d90,glass)
 for(const y of [1.875,2.65,2.87])add(x,y,z,2.34,.048,.079,rubber)
 add(x,2.36,z,.049,.96,.076,dark)
 inside.add(x,1.45,side*1.03,2.39,.24,.48,0x32647b,matte,round)
 inside.add(x,1.7,side*1.26,2.39,.57,.16,0x477d8e)
 inside.add(x,2.02,side*.72,.036,1.99,.036,metal,steel)
 inside.add(x,2.96,side*.52,3.72,.052,.21,0xffebb7,lit)
 if(quality>0)for(let n=-1;n<=1;n++){
 inside.add(x+n*.65,2.78,side*.77,.019,.26,.018,0xe7dcc4)
 inside.add(x+n*.65,2.6,side*.77,1,1,1,0xe7dcc4,matte,hoop)
 }
 if((x/4+index+side)%3===0){
 inside.add(x+.3,1.86,side*.96,.46,.72,.33,0x344158,matte,round)
 inside.add(x+.3,2.33,side*.95,.207,.27,.23,0xe7b890,matte,ball)
 inside.add(x+.3,2.42,side*.95,.23,.18,.26,dark,matte,ball)
 }
}
for(const k of [-1,1]){
 add(9.48*k,2.1,z,.48,2.15,.088,metal,steel,round)
 add(9.48*k,1.5,side*1.453,.48,.29,.026,stripe)
 add(9.48*k,2.34,side*1.455,.32,.82,.02,rubber)
}
add(0,3.12,side*1.444,19.43,.095,.03,stripe)
for(const x of [-6.8,6.8]){
 add(x,.51,side*.86,2.96,.43,.44,dark,matte,round)
 for(const n of [-1,1]){
 fine.add(x+n,.475,side*.75,.81,.81,.16,0x3c4144,steel,wheel)
 fine.add(x+n,.475,side*1.1,.36,.36,.13,0x707b82,steel,wheel)
 for(let j=0;j<4;j++)fine.add(x+n*.57,.45+j*.073,side*1.11,.41,.045,.18,0x818785)
 }
}
fine.add(0,.57,side*1.18,12,.062,.069,metal,steel)
for(let i=-4;i<=4;i+=2)add(i,.46,side*.59,1.78,.53,.95,0x39424b,matte,round)
}
for(const x of [-4,4]){
 add(x,3.78,0,4.7,.39,1.91,0xb6babd,steel,round)
 for(let j=0;j<16;j++)fine.add(x-1.98+j*.264,3.98,0,.18,.024,1.52,dark)
}
if(!end){
 for(const z of [-.31,.31]){
 fine.add(0,3.72,z,17,.045,.04,dark)
 add(.46,4.12,z,1.485,.067,.066,dark,steel,cube,.61)
 add(.46,4.92,z,1.485,.067,.066,dark,steel,cube,-.56)
 }
 add(-.17,5.327,0,.17,.07,1.83,dark,steel)
}
if(index<3)add(-9.87,2.03,0,.38,2.38,1.9,dark,matte,round)
if(end){
 add(end*9.66,1.23,0,.32,1.01,2.87,metal,steel,round)
 add(end*9.66,3.24,0,.32,.57,2.87,metal,steel,round)
 for(const d of [-1,1])add(end*9.68,2.37,1.321*d,.29,1.65,.22,metal,steel,round)
 add(end*8.48,2,0,.12,2.2,2.73,0x384a58)
 add(end*9.3,1.78,0,.82,.38,2.61,0x38414a)
 add(end*8.81,2.07,-.62,.48,.99,.49,dark,matte,round)
 add(end*9.81,2.46,0,.13,1.41,.072,rubber)
 for(const y of [1.8,3.19])add(end*9.8,y,0,.19,.41,2.74,rubber,matte,round)
 for(const d of [-1,1])add(end*9.81,2.43,1.276*d,.14,1.33,.17,rubber)
 add(end*9.87,2.45,0,.035,1.07,2.46,0x325570,glass)
 add(end*9.84,1.43,0,.08,.34,2.78,stripe)
 add(end*9.7,.71,0,.33,.56,2.46,0x737e88,steel,round)
 add(end*9.9,.71,0,.39,.36,.71,dark,matte,round)
 for(const side of [-1,1]){
 add(end*9.90,2.84,side*.61,.025,.18,1.16,0x7494ae,glass)
 fine.add(end*9.924,2.39,side*.34,.46,.031,.023,rubber,matte,cube,side*.76,Math.PI/2)
 fine.add(end*9.94,2.18,side*.54,.67,.027,.026,0x101921,matte,cube,side*.82,Math.PI/2)
 add(end*9.886,1.76,side*.99,.09,.23,.54,rubber,matte,round)
 add(end*9.94,1.77,side*.99,.032,.107,.34,end>0?0xfff8d1:0xff3021,lit,round)
 add(end*9.87,.72,side*.8,.08,.2,.42,dark)
 for(let k=0;k<4;k++)fine.add(end*9.918,.646+k*.05,side*.8,.024,.022,.39,0x869098,steel)
 fine.add(end*9.9,.55,side*.44,.072,.55,.064,dark)
 for(const y of [1.02,1.1,1.24])fine.add(end*9.834,y,side*.67,.016,.014,1.29,0x8e959e,steel)
 }
 const display=kit.sign(2.17,.34,c=>{
 c.fillStyle='#091623';c.fillRect(0,0,768,192)
 c.fillStyle=fast?'#ec4d27':'#009d94';c.fillRect(6,8,215,171)
 c.fillStyle='#fff9ed';c.font='bold 85px sans-serif';c.fillText(fast?'快速':'普通',28,125)
 c.fillStyle='#ffd198';c.fillText(up?'星川中央':'海浜公園',254,106)
 c.font='37px sans-serif';c.fillText(up?'HOSHIKAWA CHUO':'KAIHIN PARK',260,164)
 })
 display.rotation.y=end*Math.PI/2;display.position.set(end*9.902,3.214,0);group.add(display)
 const plate=kit.sign(.59,.141,c=>{c.fillStyle='#f5f3e2';c.font='bold 162px monospace';c.fillText(String((fast?3101:1101)+index),45,148)})
 plate.rotation.y=end*Math.PI/2;plate.position.set(end*9.89,1.45,.8);group.add(plate)
}
const leaves:T.Group[]=[]
for(const side of [-1,1])for(const k of [-1,1]){
 const leaf=parts()
 for(let x=-6;x<=6;x+=4){
 const a=x+k*.372,z=side*1.471
 leaf.add(a,2.04,z,.731,2.04,.044,0x96a3aa,steel)
 leaf.add(a,2.38,side*1.504,.518,.892,.043,rubber,matte,round)
 leaf.add(a,2.38,side*1.53,.44,.82,.024,0x426777,steel,round)
 leaf.add(a,1.5,side*1.504,.734,.29,.023,stripe)
 leaf.add(a,1.29,side*1.504,.734,.057,.023,stripe)
 }
 leaves.push(leaf.finish())
}
const detail=fine.finish(),salon=inside.finish()
root.add(finish(),salon,detail,...leaves)
return {root,update(distance:number,speed:number,gap:number,island:boolean){
detail.visible=distance<[32,60,110,180][quality]&&(quality>=2||speed<27)
salon.visible=distance<[31,67,130,200][quality]
leaves.forEach((g,j)=>g.position.x=(island===(j>1))?(j%2?gap:-gap):0)
}}
}
