function lines(p){
 const {length:L,left:l,d,boss,flats,width:w,a,b}=p,x=l+a,y=x+w,z=y+b
 if(![L,l,d,boss,flats,w,a,b,L-z].every(n=>Number.isFinite(n)&&n>.001&&n<5000)||!(boss>flats&&flats>d))throw Error('检查尺寸链与凸台')
 const result=[]
 for(const [name,h,c] of [['FRONT',boss/2,0],['TOP',flats/2,-boss-15]]){
 let side=[[0,d/2],[x,d/2],[x,h],[y,h],[y,d/2],[L,d/2]]
 let poly=side.concat(side.map(([u,v])=>[u,-v]).reverse())
 const add=([u,v],[j,k],layer=name)=>result.push([layer,u,c+v,j,c+k])
 poly.forEach((v,i)=>add(v,poly[(i+1)%poly.length]))
 for(let t of [x,y,l,z])add([t,-d/2],[t,d/2],t===l||t===z?'LIMIT':name)
 }
 return result
}
function dxf(p){
 let a=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 lines(p).forEach(([layer,x,y,u,v],i)=>a.push(0,'LINE',5,(256+i).toString(16),100,'AcDbEntity',8,layer,100,'AcDbLine',10,x,20,y,30,0,11,u,21,v,31,0))
 return a.concat([0,'ENDSEC',0,'EOF','']).join('\r\n')
}
function readDXF(text){
 const fail=()=>{throw Error('仅支持本包毫米双视图 LINE 模板。请核对图层、轮廓、预留线和单位。')}
 if(text.length>2e6)fail()
 const a=text.trim().split(/\r?\n/).map(s=>s.trim()),rows=[]
 let e,sec='',unit=[]
 for(let i=0;i<a.length;i+=2){
 let k=+a[i],v=a[i+1]
 if(k===9&&v==='$INSUNITS')unit.push(+a[i+3])
 if(k===0){e=null;if(v==='SECTION')sec=a[i+3];else if(v==='ENDSEC')sec='';else if(sec==='ENTITIES'){if(v!=='LINE')fail();e={};rows.push(e)}}
 else if(e)e[k]=v
 }
 if(unit.length!==1||unit[0]!==4||rows.length!==32)fail()
 let seg=rows.map(e=>{if(+e[30]||+e[31]||+e[67]||+e[39]||+e[210]||+e[220]||('230'in e&&+e[230]!==1))fail();return [e[8],+e[10],+e[20],+e[11],+e[21]]})
 let points=name=>seg.filter(s=>s[0]===name).flatMap(s=>[s.slice(1,3),s.slice(3)])
 let f=points('FRONT'),xs=[...new Set(f.map(t=>t[0]))].sort((a,b)=>a-b),ys=[...new Set(f.map(t=>Math.abs(t[1])))].sort((a,b)=>a-b)
 let [l,z]=[...new Set(points('LIMIT').map(t=>t[0]))].sort((a,b)=>a-b)
 let [,x,y,L]=xs,t=points('TOP').map(p=>p[1])
 const p={length:L,left:l,d:2*ys[0],boss:2*ys[1],flats:Math.max(...t)-Math.min(...t),width:y-x,a:x-l,b:z-y}
 for(let [n,i,j,k,h] of lines(p)){
 let m=seg.findIndex(([s,u,v,w,q])=>s===n&&Math.min(Math.hypot(i-u,j-v,k-w,h-q),Math.hypot(k-u,h-v,i-w,j-q))<1e-6)
 if(m<0)fail();seg.splice(m,1)
 }
 return p
}
if(typeof module!=='undefined')module.exports={dxf,readDXF}
