import {fileURLToPath} from "node:url"
import {Dwg_File_Type,LibreDwg} from './vendor/@mlightcad/libredwg-web/dist/libredwg-web.js'
import fs from 'node:fs'
const l=await LibreDwg.create(fileURLToPath(new URL('./vendor/@mlightcad/libredwg-web/wasm/',import.meta.url)))
const db=l.convert(l.dwg_read_data(fs.readFileSync(process.argv[2]),Dwg_File_Type.DWG))
const counts={},notes=[]
for(const e of db.entities){
counts[e.type]=(counts[e.type]||0)+1
if(['DIMENSION','MTEXT','TEXT','ACAD_PROXY_ENTITY','INSERT'].includes(e.type))notes.push({id:e.handle,type:e.type,layer:e.layer,text:e.text,raw:e.measurement})
}
fs.writeFileSync(process.argv[3],JSON.stringify({state:'REVIEW_ONLY',units:db.header.INSUNITS,counts,notes},null,2),{flag:'wx'})
