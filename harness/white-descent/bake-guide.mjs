// Writes the courses that the guide draws (public/white-descent-guide): run it from
// the root of the repository after a change to a course.
import {loadCore} from './load-core.mjs';
import {writeFileSync} from 'node:fs';
const c=loadCore(),r=v=>Math.round(v);
const TH={bears:'クマ',pits:'穴',reindeer:'トナカイ',snowmen:'雪だるま',monkeys:'サル',sleepers:'眠る大グマ',fish:'魚',lords:'湖の主',bells:'鐘',shakers:'木を揺するクマ',families:'親子グマ',broods:'子グマの兄弟',dashers:'横切るクマ',pairs:'キツネのペア',ramps:'小ジャンプ台',bridges:'つり橋'};
const CK={ball:'雪玉',slide:'雪崩',eagle:'イヌワシ',serow:'カモシカ',hare:'ユキウサギ',owl:'フクロウ',boarder:'スノーボードの動物'};
const rle=a=>{const o=[];for(const s of a){const l=o.at(-1);l&&l[0]===s?l[1]++:o.push([s,1])}return o};
const out=c.courses.map(k=>{
 const h=k.half??65,d=new c.Descent(147,{},undefined,k);
 const grid=w=>{const q=c.conditions(k,w),a=[];for(let z=5;z<k.length;z+=10){let s='';for(let i=0;i<16;i++)s+=({packed:'p',powder:'w',ice:'i'})[q.snow(-h+(i+.5)*h/8,z)];a.push(s)}return rle(a)};
 const things=[],n={};
 for(const [key,ja] of Object.entries(TH))for(const o of k[key]??[]){n[ja]=(n[ja]||0)+1;const p=key=='bridges'?{x:o.x,z:(o.start+o.end)/2}:key=='fish'?o.from:key=='lords'?o.out:key=='dashers'?o.way:o;
   if(Number.isFinite(p.x)&&Number.isFinite(p.z))things.push([r(p.x),r(p.z)]);else if(!n['?'+key]){n['?'+key]=1;console.log('no xz',k.id,key,JSON.stringify(o).slice(0,160))}}
 for(const o of k.comers??[]){const ja=CK[o.kind]??o.kind;n[ja]=(n[ja]||0)+1;const p=o.kind=='boarder'?{x:o.mid??0,z:o.z}:o.meet??o;if(Number.isFinite(p.x)&&Number.isFinite(p.z))things.push([r(p.x),r(p.z)]);else console.log('no',k.id,JSON.stringify(o).slice(0,120))}
 for(const q in n)if(q[0]=='?')delete n[q];
 return {id:k.id,name:k.name,label:k.label,note:k.note,diff:k.difficulty,len:k.length,half:h,group:k.secret?'secret':k.world?'world':'open',medals:k.medals,cap:k.cap,drop:k.stats.drop,gates:k.gates.map(g=>[r(g.x),r(g.z),g.half]),obs:d.obstacles.map(o=>[+(o.type=='rock'),r(o.x),r(o.z)]),cracks:k.cracks.map(o=>[r(o.start),r(o.end??o.start+3),r(o.left),r(o.right)]),kick:k.kickers,things,n,snow:{clear:grid('clear'),snowfall:grid('snowfall'),night:grid('night')}}});
writeFileSync('public/white-descent-guide/courses.json','[\n'+out.map(o=>JSON.stringify(o)).join(',\n')+'\n]\n');
