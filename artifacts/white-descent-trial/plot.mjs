// Plot the saved run, independent of rendering and simulation.
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
const read = (name) => JSON.parse(gunzipSync(readFileSync(new URL("short/" + name, import.meta.url))));
const runs = read("runs.json.gz"), flank = read("flank.json.gz");
const fixed = (policy) => runs.results.find((r) =>
  r.seed === 147 && r.variant === "B0" && r.layout === "grove" && r.policy === policy);
const best = flank.results.filter((r) => r.seed === 147 && r.status === "valid").sort((a,b) => a.time - b.time)[0];
const lines = [
  ["Linked turns", "#047c78", fixed("arc")],
  ["One turn", "#a053b3", best],
  ["Brake", "#2966b0", fixed("shelf")],
  ["Tuck only", "#d9501d", fixed("tuck")],
];
const x = (z) => 68 + z * 2.4, y = (lateral) => 231 + lateral * 4.5;
const label = (x,y,text,size=14,fill="#224159") =>
  console.log(`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}">${text}</text>`);
console.log('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 596" font-family="system-ui,sans-serif" role="img" aria-label="Four measured lines and speeds over 360 metres, baseline seed 147"><rect width="980" height="596" fill="#f5fafc"/>');
label(38,36,"WHITE DESCENT    /    360 m     +     B0     +     SEED 147",18);
for (const [i,[name,color,row]] of lines.entries()) {
  const a = 43 + i * 232;
  console.log(`<path d="M${a} 68h24" stroke="${color}" stroke-width="4"/>`);
  label(a+33,73,name+"   "+row.time.toFixed(3)+" s",16,color);
}
console.log('<rect x="68" y="96" width="864" height="270" fill="#deedf4"/><rect x="68" y="145.5" width="864" height="171" fill="white"/>');
for (const z of [0,60,120,180,240,300,360]) {
  console.log(`<path d="M${x(z)} 96V366 M${x(z)} 421V546" stroke="#b7ccd6"/>`);
  label(x(z)-8,568,z+" m",13);
}
for (const pos of [-20,0,20]) label(21,y(pos)+5,pos+" m",12);
label(78,116,"Powder",12);
label(78,353,"Powder",12);
label(68,404,"SPEED   /   m/s",15);
for (const v of [0,10,20,30]) {
  label(32,551-4*v,v);
  console.log(`<path d="M68 ${546-4*v}h864" stroke="#cddde4"/>`);
}
for (const [i,z] of [94,192,290].entries())
  for (const [j,l] of [0,4,8,12,16,21].entries()) {
    const r = j===5 ? 0.62 : 2.4;
    console.log(`<ellipse cx="${x(z+[0,11,-9,5,18,-4][j])}" cy="${y((i===1?1:-1)*l)}" rx="${r*2.4}" ry="${r*4.5}" fill="#627781"/>`);
  }
for (const [,color,row] of lines) {
  const trace = (row===best ? flank : runs).traces[row.trajectory];
  for (const ordinate of [(p)=>y(p[1]), (p)=>546-p[4]*4]) {
    const points = trace.map((p)=>x(p[3]).toFixed(1)+","+ordinate(p).toFixed(1)).join(" ");
    console.log(`<polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round"/>`);
  }
}
console.log("</svg>");
