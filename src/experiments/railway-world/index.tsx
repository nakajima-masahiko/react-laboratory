import {useEffect,useRef} from 'react'
import {simulate} from './engine'
import {createScene} from './scene'
export default function Railway(){
const canvas=useRef<HTMLCanvasElement>(null)
useEffect(()=>{const view=createScene(canvas.current!);view.draw(simulate(),Number(new URLSearchParams(location.search).get('t')||294));return view.destroy},[])
return <canvas ref={canvas} style={{position:'fixed',inset:0,width:'100%',height:'100%'}}/>
}
