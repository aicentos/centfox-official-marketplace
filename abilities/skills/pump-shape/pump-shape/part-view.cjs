const fs=require('fs'),path=require('path'),make=require('./assembly.cjs'),r=require('./vendor/replicad')
async function run(){
const [file,out]=process.argv.slice(2)
if(!file||!out||fs.existsSync(out+'.html')||fs.existsSync(out+'.csv'))throw Error('使用 part-view.cjs 清单.json 新文件前缀，不覆盖旧版')
const {title,parts}=JSON.parse(fs.readFileSync(file,'utf8'))
if(!Array.isArray(parts)||!parts.length)throw Error('清单为空')
const oc=await require('./vendor/replicad-opencascadejs')();r.setOC(oc)
const data=[]
for(const p of parts){
if(![p.name,p.group,p.type||'示意件'].every(s=>typeof s==='string'&&s.trim()&&!/^[=+@-]|[,\r\n]/.test(s))||!/^#[\da-f]{6}$/i.test(p.color)||!Array.isArray(p.offset)||p.offset.length!==3||!p.offset.every(Number.isFinite))throw Error('名称、分组、颜色或位移无效')
let shape=await r.importSTEP(new Blob([fs.readFileSync(path.resolve(path.dirname(file),p.file))]))
if(!new oc.BRepCheck_Analyzer(shape.wrapped,true,false,false).IsValid()||r.measureVolume(shape)<=0)throw Error('无效实体 '+p.file)
let {vertices:v,triangles:t,normals:n}=shape.mesh({tolerance:.08,angularTolerance:.18})
if(!t.length)throw Error('空网格')
data.push({name:p.name,group:p.group,type:p.type||'示意件',color:p.color,offset:p.offset,v,t,n})
}
make(data,out,title||'装配浏览')
}
run().catch(e=>{console.error(e);process.exitCode=1})
