import {useEffect,useRef,useState,useCallback} from 'react'
import {Link} from 'react-router-dom'
import {compare} from './compare'
import {decision,frame,stations} from './engine'
import {createScene} from './scene'
import {Comparison,Control} from './panels'
import {clock,label,late,names,status,type Case} from './presentation'
import './style.css'

const cameras=['ホーム','編成追尾','運転席','上空俯瞰']
const tabs=['鑑賞','指令','比較']
const opening=259
export default function Railway(){
const [options]=useState(()=>compare())
const [key,setKey]=useState<Case>('normal')
const [tab,setTab]=useState(0)
const [mode,setMode]=useState(0)
const [station,setStation]=useState(2)
const [selected,setSelected]=useState(0)
const [rate,setRate]=useState(2.5)
const [playing,play]=useState(true)
const [time,display]=useState(opening)
const cursor=useRef(opening)
const canvas=useRef<HTMLCanvasElement>(null)
const view=useRef<ReturnType<typeof createScene>|null>(null)
const run=options[key].run
const train=run.trains[selected]
const f=frame(train,time)
const go=useCallback((value:number)=>{
 cursor.current=value
 display(value)
},[])
const pick=useCallback((i:number)=>{setSelected(i);setMode(1);setTab(0)},[])
function restart(scenario:Case,start:number,speed:number){
setKey(scenario);setMode(0);setSelected(0);setStation(start?2:0);setTab(0);setRate(speed);play(true);go(start)
}
useEffect(()=>{
const scene=createScene(canvas.current!)
view.current=scene
return ()=>scene.destroy()
},[])
useEffect(()=>{
let previous=performance.now(),id=0
function draw(now:number){
const delta=Math.max(0,now-previous)/1000
previous=now
if(playing&&tab!==2){
 cursor.current=Math.min(run.time,cursor.current+delta*rate)
 if(cursor.current>=run.time)play(false)
}
const value=cursor.current
display(Math.floor(value))
if(tab===0)view.current?.draw(run,value,station,mode,selected)
if(playing&&tab!==2)id=requestAnimationFrame(draw)
}
function refresh(){cancelAnimationFrame(id);id=requestAnimationFrame(draw)}
refresh()
window.addEventListener('resize',refresh)
return ()=>{cancelAnimationFrame(id);window.removeEventListener('resize',refresh)}
},[mode,selected,station,rate,playing,tab,run])
function seek(value:number){
play(false);go(value)
if(!tab)view.current?.draw(run,value,station,mode,selected)
}
return <main className="railway">
<canvas ref={canvas} aria-label="汐見線 3D風景"/>
<header><Link to="/">←</Link><strong>RAILWAY WORLD <small>汐見線の朝</small></strong>
<nav>{tabs.map((s,i)=><button key={s} aria-pressed={tab===i} onClick={()=>setTab(i)}>{s}</button>)}</nav>
<time>{clock(time)}</time></header>
{!tab?<section className="rw-landscape">
<div className="rw-sign"><b>0{station+1}</b><div>{mode&&f?label(train):stations[station]}<small>{names[key]}</small></div></div>
<div className="rw-signal">{run.signals[Math.floor(time)]?'◯ 進行':'× 停止'} 汐見 待避線</div>
</section>:<article>{tab===1?<Control run={run} selected={selected} time={time} plan={options.normal.run} pick={pick}/>:<Comparison options={options} choose={k=>restart(k,decision,5)}/>}</article>}
<footer>
{tab!==2&&<>
<div className="rw-row">
<select aria-label="列車" value={selected} onChange={e=>pick(+e.target.value)}>{run.trains.map((t,i)=><option value={i} key={i}>{label(t)}</option>)}</select>
<b>{Math.round((f?.v??0)*3.6)} km/h</b>
<span>次 {f&&f.next>=0?stations[f.next]:'—'} +{late(train,options.normal.run.trains[selected],time)}秒</span>
<span className="rw-reason">{status(train,time)}</span>
</div>
{!tab&&<div className="rw-row">
<select aria-label="駅" value={station} onChange={e=>{setStation(+e.target.value);setMode(0)}}>{stations.map((s,i)=><option key={s} value={i}>{s}</option>)}</select>
{cameras.map((s,i)=><button key={s} aria-pressed={mode===i} onClick={()=>setMode(i)}>{s}</button>)}
</div>}
<div className="rw-row">
<button aria-label={playing?'一時停止':'再生'} onClick={()=>play(!playing)}>{playing?'Ⅱ':'▶'}</button>
{[1,2.5,5,30].map(r=><button key={r} aria-pressed={r===rate} onClick={()=>setRate(r)}>{r}×</button>)}
<input aria-label="運行時刻" type="range" min="0" max={run.time} value={time} onChange={e=>seek(+e.target.value)}/>
</div></>}
<div className="rw-row">
<button onClick={()=>restart('normal',0,5)}>朝の始発から</button>
<button onClick={()=>restart('normal',opening,2.5)}>追い越しをもう一度</button>
<button onClick={()=>{restart('hold',0,30);setSelected(1)}}>15分遅延</button>
<button onClick={()=>{restart('hold',decision,5);setTab(2);play(false)}}>判断へ</button>
<button onClick={()=>restart('normal',opening,2.5)}>リセット</button>
</div>
</footer></main>
}
