const fs=require('fs'),r=require('./vendor/replicad'),init=require('./vendor/replicad-opencascadejs')
async function run(){
const {readDXF,dxf}=require('./exchange.cjs')
const path=process.argv[2]||'params.json',cad=/[.]dxf$/i.test(path),source=fs.readFileSync(path,'utf8')
const p=cad?{...require('./params.json'),...readDXF(source)}:JSON.parse(source),out=process.argv[3]||'demo'
if(process.argv[4]){
let changes=JSON.parse(fs.readFileSync(process.argv[4]))
for(let [k,v] of Object.entries(changes)){if(!Object.hasOwn(p,k)||!Number.isFinite(v))throw Error('未知参数');p[k]=v}
}
let {length:L,d,boss,flats,width:w,left,a,b,twist,span,chord,thickness}=p,x=left+a,right=L-x-w-b
if(![L,d,boss,flats,w,left,a,b,right,span,chord,thickness].every(v=>Number.isFinite(v)&&v>0&&v<5000)||!(boss>flats&&flats>d&&chord>thickness*2&&Number.isFinite(twist)&&Math.abs(twist)<=70))throw Error('参数冲突或超出示例范围')
fs.mkdirSync(out)
const oc=await init();r.setOC(oc)
const save=(name,data)=>fs.writeFileSync(out+'/'+name,data)
save('params.json',JSON.stringify(p,null,2))
const cyl=(dia,len,pos)=>r.makeCylinder(dia/2,len,[pos,0,0],[1,0,0])
let stud=cyl(d,L,0).fuse(cyl(boss,w,x).intersect(r.makeBox([x-1,-flats/2,-boss],[x+w+1,flats/2,boss])))
let sections=[0,.25,.5,.75,1].map(t=>r.drawEllipse(chord*(1-.3*t)/2,thickness*(1-.2*t)/2).sketchOnPlane("XY",span*t).wire.rotate(t*twist,[0,0,0],[0,0,1]).translate([12*t,10*t*t,0]))
let loft=new oc.BRepOffsetAPI_ThruSections(true,false,1e-6);loft.CheckCompatibility(false);sections.forEach(s=>loft.AddWire(s.wrapped));loft.Build();let blade=r.cast(loft.Shape())
let stats={right,mode:'DEMO ONLY'}
for(const [id,s] of Object.entries(cad?{stud}:{stud,blade})){
let blob=s.blobSTEP(),bytes=Buffer.from(await blob.arrayBuffer()); save(id+'.step',bytes)
let q=await r.importSTEP(new Blob([fs.readFileSync(out+'/'+id+'.step')]))
let volume=r.measureVolume(q),delta=Math.abs(volume-r.measureVolume(s)),box=q.boundingBox.bounds,size=box[1].map((v,i)=>v-box[0][i])
stats[id]={size,volume,delta}
let {vertices,triangles}=q.mesh({tolerance:0.08,angularTolerance:0.2});save(id+".json",JSON.stringify({vertices,triangles}))
if(!(volume>0&&delta<.001&&(id==='stud'?[L,flats,boss].every((n,i)=>Math.abs(n-size[i])<.001):Math.abs(span-size[2])<.001)))throw Error(JSON.stringify(stats))
for(let v of ['XZ','XY','YZ'])save(id+v+'.svg',r.drawProjection(q,v).visible.toSVG(3))
}
let doc=dxf(p),back=readDXF(doc)
for(let k of Object.keys(back))if(Math.abs(p[k]-back[k])>1e-6)throw Error('DXF roundtrip failed')
save('stud.dxf',doc)
save('check.json',JSON.stringify(stats,null,2)); console.log(stats)
}
run().catch(e=>{console.error(e);process.exitCode=1})
