import {fileURLToPath} from 'node:url'
import {Dwg_File_Type,LibreDwg} from './vendor/@mlightcad/libredwg-web/dist/libredwg-web.js'
import fs from 'node:fs'
import init from './vendor/replicad-opencascadejs/dist/replicad_single.js'
import * as r from './vendor/replicad/dist/replicad.js'
import writer from './write.cjs'
import tools from './section.cjs'
const [file,out,index,mm]=process.argv.slice(2)
const l=await LibreDwg.create(fileURLToPath(new URL('./vendor/@mlightcad/libredwg-web/wasm/',import.meta.url)))
let warnings=[];console.warn=(...m)=>warnings.push(m.join(' '))
const parse=b=>l.convert(l.dwg_read_data(b,Dwg_File_Type.DWG))
let d=parse(fs.readFileSync(file)),sets=tools.loops(d.entities)
console.log(JSON.stringify({units:d.header.INSUNITS,warnings,contours:sets.map(c=>c.map(i=>i.h))}))
if(!out)process.exit(0)
if(warnings.length||d.header.INSUNITS!==4||!sets[index-1])throw Error('需核实输入图纸、单位与轮廓编号')
let chain=sets[index-1],h=Number(mm)
r.setOC(await init())
let s=tools.section(r,chain,h)
const holes=JSON.parse(process.argv[6]||'[]')
if(!Array.isArray(holes)||holes.length>32)throw Error('孔数量')
for(const {x,y,d} of holes){
 if(![x,y,d].every(Number.isFinite)||d<.01||d>5000)throw Error('孔参数')
 const before=r.measureVolume(s)
 s=s.cut(r.makeCylinder(d/2,h+2,[x,y,-1]))
 const v=Math.PI*d*d*h/4
 if(Math.abs(before-r.measureVolume(s)-v)>v*1e-6)throw Error('孔超出轮廓或重合')
}
let step=s.blobSTEP(),q=await r.importSTEP(step),box=q.boundingBox.bounds,size=box[1].map((n,i)=>n-box[0][i]),volume=r.measureVolume(q)
if(!(volume>0&&Math.abs(volume-r.measureVolume(s))<.001&&Math.abs(size[2]-h)<.001))throw Error('STEP failed')
let doc=tools.sectionDXF(chain,h,box,holes),dwg=writer(doc),back=parse(dwg)
if(back.header.INSUNITS!==4||warnings.length||back.entities.length!==chain.length+holes.length+4)throw Error('DWG failed')
let entities=back.entities.slice()
function match(k,layer,nums){
let n=entities.findIndex(i=>{
if(i.layer!==layer||i.type!==k)return false
let arr=k==='CIRCLE'?[i.center.x,i.center.y,i.radius]:k==='ARC'?[i.center.x,i.center.y,i.radius,i.startAngle,i.endAngle]:[i.startPoint.x,i.startPoint.y,i.endPoint.x,i.endPoint.y]
return nums.every((v,j)=>Math.abs(arr[j]-v)<1e-6)})
if(n<0)throw Error('DWG geometry failed '+JSON.stringify(nums));entities.splice(n,1)}
for(const b of holes)match('CIRCLE','PROFILE',[b.x,b.y,b.d/2])
for(let e of chain)if(e.arc)match('ARC','PROFILE',e.arc);else match('LINE','PROFILE',[...e.a,...e.b])
let [[x,y],[u]]=box,t=y-15,ps=[[x,t],[u,t],[u,t-h],[x,t-h]]
ps.forEach((p,i)=>match('LINE','DEPTH',[...p,...ps[(i+1)%4]]))
fs.mkdirSync(out)
let save=(n,b)=>fs.writeFileSync(out+'/section.'+n,b)
save('dwg',dwg);save('step',Buffer.from(await step.arrayBuffer()));save('dxf',doc)
save('json',JSON.stringify({purpose:'Section sample only',depthInput:h,holes,size,volume,matched:back.entities.length,chain},null,2))
for(let v of ['XY','XZ','YZ'])save(v+'.svg',r.drawProjection(q,v).visible.toSVG(3))
console.log({size,volume,matched:back.entities.length})
