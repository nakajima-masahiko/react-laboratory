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
import {compare,demand,measure} from '../src/experiments/railway-world/compare.ts'
function census(riders,groups,events){
assert.equal(riders.length,groups.length,'lost')
const ids=new Set()
for(const r of riders){
assert(!ids.has(r.id),'duplicate')
ids.add(r.id)
assert.equal(r.count,groups[r.id].count,'lost')
assert(events.some(e=>e.id===r.train&&e.kind==='着'&&e.time===r.arrival&&e.station===r.to),'lost')
assert(events.some(e=>e.id===r.train&&e.kind==='発'&&e.station===r.from&&e.time>=r.time+4&&e.time<r.arrival),'lost')
}
}
let current
try{
const {normal,hold,first}=compare()
const a=normal.run
const [local,rapid]=timetable
const at=(id,kind)=>a.events.find(e=>e.id===id&&e.kind===kind&&e.station===2).time
assert(at(local.id,'着')<at(rapid.id,'通')&&at(rapid.id,'通')<at(local.id,'発'))
assert(hold.affected>0)
assert.equal(hold.run.events.find(e=>e.id===rapid.id&&e.kind==='発').time,rapid.start+900)
assert.deepEqual(simulate(),a)
assert.deepEqual(simulate(timetable,900,true),first.run)
assert.equal(measure([{arrival:100,count:3},{arrival:20,count:4}],[{arrival:60},{arrival:50}]).minutes,2)
assert.equal(measure([{count:2}],[{arrival:20}]).minutes,Infinity)
for(const [pattern,damage] of [
 [/overlap/,r=>r.trains.push(r.trains[0])],
 [/switch/,r=>r.locks[at(rapid.id,'通')].D3900='other'],
 [/red/,r=>r.signals[at(local.id,'発')]=false],
 [/missed/,r=>r.events.shift()],
 [/deadlock/,r=>r.time=5400]
]){
const broken=structuredClone(a)
damage(broken)
assert.throws(()=>check(broken),pattern)
}
assert.throws(()=>census(normal.riders.slice(1),demand(42),a.events),/lost/)
assert.throws(()=>census(normal.riders.map((r,i)=>i===1?normal.riders[0]:r),demand(42),a.events),/duplicate/)
const summary=[]
for(const seed of [42,7,2026])for(const delay of [0,180,420,900]){
const result=compare(seed,delay)
for(const key of ['normal','hold','first']){
const {run,riders,...stats}=result[key]
current=run
context={seed,delay,key}
check(run)
census(riders,demand(seed),run.events)
assert(stats.valid)
writeFileSync(out+'/'+[seed,delay,key].join('-')+'.json',JSON.stringify({seed,delay,key,events:run.events,riders,stats}))
}
summary.push({seed,delay,B:result.hold.minutes,C:result.best.minutes,max:result.best.max,first:result.first===result.best})
}
assert.deepEqual(compare(42,900).first,first)
assert.deepEqual(simulate(timetable,900,false,simulate(timetable,900,false,undefined,decision)),hold.run)
writeFileSync(out+'/summary.json',JSON.stringify(summary,null,2))
console.table(summary)
}catch(error){
console.error(context,current?.events.filter(e=>e.time<=context.time).slice(-5))
throw error
}
