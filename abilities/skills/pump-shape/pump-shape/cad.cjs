const fs=require('fs'),r=require('./vendor/replicad'),path=require('path'),write=require('./write.cjs')
async function cad(src,dir,part){
 let oc=await require('./vendor/replicad-opencascadejs')();r.setOC(oc)
 if(part&&!/^[1-9][0-9]*$/.test(part))throw Error("编号从 1 起")
 let q=await r.importSTEP(new Blob([fs.readFileSync(src)]))
 if(part)q=r.cast([...r.iterTopo(q.wrapped,'solid')][Number(part)-1])
 const a=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 let x=0,counts=[],n=0
 for(let layer of ['XZ','YZ','XY']){
 let edges=r.makeProjectedEdges(q,r.lookFromPlane(layer),false).visible
 let pts=[],left=Infinity,bottom=Infinity,right=-Infinity
 for(let e of edges){
 let count=e.geomType==='LINE'?1:Math.max(3,Math.min(160,Math.ceil(e.length/1.5)))
 let chain=[]
 for(let i=0;i<=count;i++){let [u,v]=e.pointAt(i/count).toTuple();left=Math.min(left,u);bottom=Math.min(bottom,v);right=Math.max(right,u);chain.push([u,v])}
 pts.push(chain)}
 for(let chain of pts)for(let i=1;i<chain.length;i++){
 let [u,v]=chain[i-1],[w,y]=chain[i]
 if(Math.hypot(w-u,y-v)<1e-6)continue
 a.push(0,'LINE',5,(++n+255).toString(16),100,'AcDbEntity',8,layer,100,'AcDbLine',10,u+x-left,20,v-bottom,30,0,11,w+x-left,21,y-bottom,31,0)}
 counts.push({layer,edges:edges.length,width:right-left,n});console.log(counts.at(-1));x+=right-left+30}
 let doc=a.concat([0,'ENDSEC',0,'EOF','']).join('\r\n')
 let dest=path.join(dir,part?'P'+part:'H37')
 fs.writeFileSync(dest+'.dxf',doc);fs.writeFileSync(dest+'.dwg',write(doc));const tmp=fs.mkdtempSync(path.join(require('os').tmpdir(),'pump-read-'))
 try{
 const out=path.join(tmp,'read.json')
 require('child_process').execFileSync(process.execPath,[path.join(__dirname,'inspect.mjs'),dest+'.dwg',out])
 const info=JSON.parse(fs.readFileSync(out))
 if(!n||info.units!==4||info.counts.LINE!==n)throw Error('DWG 回读异常')
 fs.writeFileSync(dest+'-cad.json',JSON.stringify({views:counts,readback:info}))
 const bounds=q.boundingBox.bounds
 require('./dim.cjs')(dest,bounds[1].map((v,i)=>v-bounds[0][i]))
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
cad(...process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1})
