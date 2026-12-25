import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {LibreDwg,Dwg_File_Type} from './vendor/@mlightcad/libredwg-web/dist/libredwg-web.js'
import tools from './design.cjs'
import views from './views.cjs'
import write from './write.cjs'
import review from './policy.cjs'
const [src,out,drawing]=process.argv.slice(2),request=JSON.parse(fs.readFileSync(src)),{kind,policy}=request
if(fs.existsSync(out))throw Error('目标版本已存在')
let l
async function parse(bytes){
 l??=await LibreDwg.create(fileURLToPath(new URL('./vendor/@mlightcad/libredwg-web/wasm/',import.meta.url)))
 let log=console.warn,warning=false;console.warn=()=>warning=true
 try{let db=l.convert(l.dwg_read_data(bytes,Dwg_File_Type.DWG));if(warning)throw Error('DWG 有解析警告');return views.infer(kind,db)}finally{console.warn=log}}
let source=drawing?await parse(fs.readFileSync(drawing)):request.params
if(drawing&&request.confirm!==true){console.log(JSON.stringify(source));process.exit(0)}
let params={...source,...request.changes}
const {mesh,report,step}=await tools.design(kind,params)
let dwg
if(['shaft','cover','housing'].includes(kind)){
 dwg=write(views.dxf(kind,params));let back=await parse(dwg)
 for(let key in back)if([back[key]].flat().some((v,i)=>!(Math.abs(v-[params[key]].flat()[i])<1e-5)))throw Error('DWG mismatch '+key)
 report.dwg=back}
fs.mkdirSync(out)
let save=(n,b)=>fs.writeFileSync(out+'/'+n,b)
save('part.step',step);if(dwg)save('part.dwg',dwg)
save('mesh.json',JSON.stringify(mesh));save('params.json',JSON.stringify({kind,params,policy},null,2));save('report.json',JSON.stringify({kind,source,params,report,quality:review(kind,params,policy)},null,2))
