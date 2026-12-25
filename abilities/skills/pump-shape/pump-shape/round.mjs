import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {Dwg_File_Type,LibreDwg} from './vendor/@mlightcad/libredwg-web/dist/libredwg-web.js'
import * as r from './vendor/replicad/dist/replicad.js'
import init from './vendor/replicad-opencascadejs/dist/replicad_single.js'
import tools from './round.cjs'
import write from './write.cjs'
const [src,out,change]=process.argv.slice(2)
const l=await LibreDwg.create(fileURLToPath(new URL('./vendor/@mlightcad/libredwg-web/wasm/',import.meta.url)))
function parse(bytes){
 const warnings=[],old=console.warn;console.warn=(...m)=>warnings.push(m.join(' '))
 try{let d=l.convert(l.dwg_read_data(bytes,Dwg_File_Type.DWG));return tools.inferRound({entities:d.entities,units:d.header.INSUNITS,warnings})}finally{console.warn=old}
}
const input=/\.dwg$/i.test(src)?parse(fs.readFileSync(src)):JSON.parse(fs.readFileSync(src))
let p={...input}
if(change)for(let [k,v] of Object.entries(JSON.parse(fs.readFileSync(change)))){if(!Object.hasOwn(input,k)||!Number.isFinite(v))throw Error('未知改型参数');p[k]=v}
await init().then(r.setOC)
let {q,blob,report}=await tools.roundBuild(r,p),dwg=write(tools.roundDXF(p)),back=parse(dwg)
for(let k of Object.keys(back))if(!['angle','kind'].includes(k)&&!(Math.abs(back[k]-p[k])<1e-5))throw Error('DWG '+k)
if(p.kind!==back.kind||p.count&&Math.abs(Math.sin((p.angle-back.angle)*p.count*Math.PI/360))>1e-6)throw Error('阵列角度不符')
fs.mkdirSync(out)
let save=(n,b)=>fs.writeFileSync(out+'/'+n,b)
save('part.step',Buffer.from(await blob.arrayBuffer()));save('part.dwg',dwg)
for(let v of ['XY','XZ','YZ'])save(v+'.svg',r.drawProjection(q,v).visible.toSVG(3))
save('params.json',JSON.stringify(p,null,2));save('report.json',JSON.stringify({input,back,...report},null,2));console.log(back)
