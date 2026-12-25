const r=require('./vendor/replicad'),fs=require('fs')
async function main(){
const [src,input]=process.argv.slice(2),{a,b}=JSON.parse(input)
r.setOC(await require('./vendor/replicad-opencascadejs')())
const q=await r.importSTEP(new Blob([fs.readFileSync(src)]))
const solids=[...r.iterTopo(q.wrapped,'solid')].map(x=>r.cast(x))
const s=solids[a-1]
if(!s)throw Error('无效零件编号')
const xyz=t=>[t.X(),t.Y(),t.Z()]
const features=[]
s.faces.forEach((f,i)=>{
 if(f.geomType==='PLANE')features.push({i,type:'plane',pos:f.center.toTuple(),axis:f.normalAt().toTuple()})
 if(f.geomType==='CYLINDRE'){
 const adaptor=f.surface,c=adaptor.wrapped.Cylinder(),ax=c.Axis()
 features.push({i,type:'cylinder',axis:xyz(ax.Direction()),pos:xyz(ax.Location()),diameter:c.Radius()*2,inside:f.orientation==='backward'})
 }
})
const result={a,features}
if(b){
 if(!solids[b-1]||a===b)throw Error('请选择两个不同零件')
 result.distance=r.measureDistanceBetween(s,solids[b-1])
 if(!Number.isFinite(result.distance))throw Error('距离求解失败')
}
console.log(JSON.stringify(result))
}
main().catch(e=>{console.error(e);process.exitCode=1})
