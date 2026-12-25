const fs=require('fs'),r=require('./vendor/replicad'),path=require('path'),cp=require('child_process')
module.exports=async function(out,mesh,params,oc,back){
const file=n=>path.join(out,n),save=(n,v)=>fs.writeFileSync(file(n),v)
let solids=[...r.iterTopo(back.wrapped,'solid')].map(t=>r.cast(t))
const id=i=>'p'+String(i+1).padStart(3,'0')
let meta=solids.map((s,i)=>{
 let bounds=s.boundingBox.bounds,size=bounds[1].map((n,j)=>n-bounds[0][j]),volume=r.measureVolume(s)
 let m=mesh[i],lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity),indices=[],map=new Map()
 for(let j=0;j<m.v.length;j+=3){let p=m.v.slice(j,j+3);p.forEach((v,k)=>{lo[k]=Math.min(v,lo[k]);hi[k]=Math.max(v,hi[k])});let key=p.join(' ');if(!map.has(key))map.set(key,map.size+1);indices.push(map.get(key))}
 let obj=[...map.keys()].map(k=>'v '+k)
 for(let j=0;j<m.t.length;j+=3){
 let a=m.t.slice(j,j+3).map(k=>indices[k]);obj.push('f '+a.join(' '))
 }
 save(id(i)+'.obj',obj.join('\n')+'\n')
 let topology=require("./topology.cjs")(m)
 if(size.some((_,k)=>Math.abs(lo[k]-bounds[0][k])>.25||Math.abs(hi[k]-bounds[1][k])>.25))throw Error('STEP mapping '+id(i))
 return {id:id(i),bounds,size,volume,aspect:Math.max(...size)/Math.min(...size),...topology}
})
save('H37.sculta',meta.map(m=>m.id+' = load("'+m.id+'.obj")').join('\n')+'\n')
let exe=process.env.SCULTA_BIN||'sculta',sculta='未运行',findings=[],sc=null
try{
 function run(args){let x=cp.spawnSync(exe,args,{cwd:out,encoding:'utf8',maxBuffer:32e6,timeout:120000});if(x.error)throw x.error;return x.stdout}
 let version=run(['--version']).trim()
 let common=['--unit','mm','--strict','--scene','--json']
 sc=JSON.parse(run(['eval',...common,'-o','H37.glb','--render','H37.png','--size','900','H37.sculta']))
 if(!sc.ok||Object.keys(sc.parts).length!==meta.length)throw Error('Sculta incomplete')
 meta.forEach(m=>m.watertight=sc.parts[m.id].watertight)
 let lint=JSON.parse(run(['lint',...common,'--profile','mechanical','--critique','H37.sculta']))
 findings=lint.findings;save('lint.json',JSON.stringify(lint));sculta=version
}catch(e){sculta='未完成 '+e.message.slice(0,100)}
console.log(sculta,findings.length)
let pairs=[],errors=[],tested=0,excluded=0
for(let i=0;i<meta.length;i++)for(let j=i+1;j<meta.length;j++){
 let a=meta[i].bounds,b=meta[j].bounds
 let code=findings.find(f=>[id(i)+'<->'+id(j),id(j)+'<->'+id(i)].includes(f.part))?.code
 let sep=Math.max(...a[0].map((x,k)=>Math.max(x-b[1][k],b[0][k]-a[1][k])))
 if(sep>params.gap+.00001&&!code){excluded++;continue}
 try{
 let d=r.measureDistanceBetween(solids[i],solids[j]),v=d<=1e-6?Math.abs(r.measureVolume(solids[i].intersect(solids[j]))):0
 if(!Number.isFinite(d+v))throw Error('nonfinite')
 tested++
 let status=v>1e-6?'重叠':d>1e-6&&d<=params.gap?'间隙':d<=1e-6?'接触':'已排除'
 pairs.push({i,j,d,v,status,code})
 }catch(e){errors.push({i,j,error:String(e)})}
}
let size=back.boundingBox.bounds,results={params,sculta,findings:findings.length,meta,pairs,errors,tested,excluded,dimensions:size[1].map((v,k)=>v-size[0][k]),total:r.measureVolume(back)}
save('audit.json',JSON.stringify(results,null,2));console.log(tested,excluded,errors.length,pairs.filter(p=>p.status==='重叠').length)
return results}
