import {fileURLToPath} from "node:url"
import {Dwg_File_Type,LibreDwg} from './vendor/@mlightcad/libredwg-web/dist/libredwg-web.js'
import fs from 'node:fs'
const l=await LibreDwg.create(fileURLToPath(new URL('./vendor/@mlightcad/libredwg-web/wasm/',import.meta.url)))
const db=l.convert(l.dwg_read_data(fs.readFileSync(process.argv[2]),Dwg_File_Type.DWG))
import tools from './section.cjs'
let entities=[],skipped=0
for(const e of db.entities){
 const k=e.type,a={k,id:e.handle,l:e.layer}
 if(e.extrusionDirection?.z<.99999||e.isVisible===false){skipped++;continue}
 if(k==='LINE')Object.assign(a,{x:e.startPoint.x,y:e.startPoint.y,u:e.endPoint.x,v:e.endPoint.y})
 else if(['CIRCLE','ARC'].includes(k))Object.assign(a,{x:e.center.x,y:e.center.y,r:e.radius,s:e.startAngle,t:e.endAngle})
 else if(['DIMENSION','TEXT','MTEXT'].includes(k)){
 const p=k==='DIMENSION'?e.textPoint:e.insertionPoint
 if(!p){skipped++;continue}
 const n=Number.isFinite(e.measurement)?+e.measurement.toFixed(5):'?'
 Object.assign(a,{x:p.x,y:p.y,text:String(e.text||n).replace('%%c','Ø').replace('<>',n).slice(0,100),n})
 }else{skipped++;continue}
 if(Number.isFinite(a.x+a.y))entities.push(a)
}
fs.writeFileSync(process.argv[3],JSON.stringify({entities,skipped,loops:tools.loops(db.entities).map(c=>c.map(i=>i.h))}))
