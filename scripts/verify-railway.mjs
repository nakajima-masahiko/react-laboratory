import assert from 'node:assert/strict'
import {simulate,edges,timetable,decision} from '../src/experiments/railway-world/engine.ts'
import {writeFileSync,mkdirSync} from 'node:fs'
const out='node_modules/.cache/railway'
mkdirSync(out,{recursive:true})
let context={}
function check(run){
const seen=new Set()
for(const t of run.trains){
const {s,frames}=t
const stops=s.fast?[0,3,5]:[0,1,2,3,4,5]
if(s.up)stops.reverse()
for(let i=0;i<frames.length;i++){
const f=frames[i],prev=frames[i-1],time=t.begin+i
context={...context,time,id:s.id,x:f.x}
assert(!f.door||!f.v,'door')
assert(f.v>=0&&f.v<=(s.fast?30:22)&&Math.abs(f.v-(prev?.v??0))<=1,'speed')
if(prev)assert.equal(prev.x+prev.v,f.x,'motion')
if(time<s.start)assert.equal(f.x,0,'early')
for(const [j,e] of edges.entries()){
if(e>f.x||f.x-80>=(edges[j+1]??11000))continue
const code=(s.up?'U':s.fast&&e<50?'R':!s.fast&&e===3900?'L':'D')+e
context.section=code
const key=time+code
assert(!seen.has(key),'overlap')
seen.add(key)
assert.equal(run.locks[time][code],s.id,'switch')
if(prev&&prev.x<e){
const aspect=run.locks[time-1][code]
assert(!aspect||aspect===s.id,'red')
}
}
if(!s.up&&!s.fast&&prev?.x===4000&&f.x>4000)assert(run.signals[time-1],'red')
}
for(const station of stops){
const dep=run.events.find(e=>e.id===s.id&&e.station===station&&e.kind==='発')
assert(dep&&frames[dep.time-t.begin]?.x===(s.up?5-station:station)*2000,'missed')
if(station!==stops[0]){
const arr=run.events.find(e=>e.id===s.id&&e.station===station&&e.kind==='着')
assert(arr&&dep.time-arr.time>=25&&frames[arr.time-t.begin].door,'missed')
}
}
assert(frames.at(-1).x+frames.at(-1).v>=10800,'deadlock')
}
assert(run.time<5400,'deadlock')
}
const normal=simulate()
check(normal)
console.log('verified',normal.trains.length)
