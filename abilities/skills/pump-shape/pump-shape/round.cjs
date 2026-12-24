const roundLabels={outer:'外径',bore:'通孔直径',height:'轴向长度',pitch:'节圆直径',hole:'螺栓孔径',count:'孔数',angle:'首孔角 °'}
const roundTypes={flange:{outer:180,bore:80,height:18,pitch:140,hole:14,count:8,angle:22.5},sleeve:{outer:50,bore:35,height:78}}
function bolts(p){
 if(!Object.hasOwn(roundTypes,p.kind))throw Error('未知类型')
 if(!Object.keys(roundTypes[p.kind]).every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<=5000)||!(p.outer>p.bore&&p.bore>.01&&p.height>.01))throw Error('核对外径、内孔、长度，单位 mm')
 if(p.kind==='sleeve')return []
 if(!(Number.isInteger(p.count)&&p.count>=3&&p.count<=48&&p.hole>.01&&p.pitch-p.hole>p.bore&&p.pitch+p.hole<p.outer&&p.hole<p.pitch*Math.sin(Math.PI/p.count)))throw Error('孔数须为 3–48，孔不得相交、相切或穿出内外壁')
 return Array.from({length:p.count},(_,i)=>{let t=(p.angle+i*360/p.count)*Math.PI/180;return [p.pitch*Math.cos(t)/2,p.pitch*Math.sin(t)/2]})
}
function elevations(p){
 let ys=[p.outer/2,-p.outer/2,p.bore/2,-p.bore/2]
 for(let [,y] of bolts(p))ys.push(y+p.hole/2,y-p.hole/2)
 return ys.sort((a,b)=>a-b).filter((y,i,a)=>!i||Math.abs(y-a[i-1])>1e-6)
}
function roundDXF(p){
 let a=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 function circle(x,y,d){a.push(0,'CIRCLE',100,'AcDbEntity',8,'FRONT',100,'AcDbCircle',10,x,20,y,30,0,40,d/2)}
 function line(x,y,u,v){a.push(0,'LINE',100,'AcDbEntity',8,'TOP',100,'AcDbLine',10,x,20,y,30,0,11,u,21,v,31,0)}
 circle(0,0,p.outer);circle(0,0,p.bore)
 for(let [x,y] of bolts(p))circle(x,y,p.hole)
 let r=p.outer/2,l=r+25,u=l+p.height
 for(let y of elevations(p))line(l,y,u,y)
 for(let x of [l,u])line(x,-r,x,r)
 return a.concat([0,'ENDSEC',0,'EOF','']).join('\r\n')
}
function inferRound({entities:es,units,warnings=[]}){
 function ok(v,msg='图纸不符合双视图通孔件条件'){if(!v)throw Error(msg)}
 ok(units===4&&!warnings.length,'单位未核准或存在解析警告')
 ok(es.every(e=>['LINE','CIRCLE'].includes(e.type)&&!e.thickness&&Math.abs((e.extrusionDirection?.z??1)-1)<1e-8),'存在其他对象，需核查图纸')
 let cs=es.filter(e=>e.type==='CIRCLE').sort((a,b)=>b.radius-a.radius),ls=es.filter(e=>e.type==='LINE')
 ok(cs.length>=2&&cs.length<=50&&cs.every(e=>!e.center.z)&&ls.every(e=>!e.startPoint.z&&!e.endPoint.z))
 let {x,y}=cs[0].center,near=(v,w)=>Math.abs(v-w)<1e-5,rad=e=>Math.hypot(e.center.x-x,e.center.y-y)
 let center=cs.filter(e=>near(rad(e),0)),holes=cs.filter(e=>!near(rad(e),0))
 ok(center.length===2,'需要两个同心圆定义外径和通孔')
 let ends=ls.filter(e=>near(e.startPoint.x,e.endPoint.x)).sort((a,b)=>a.startPoint.x-b.startPoint.x)
 ok(ends.length===2,'需要轴向视图的两条端边')
 let [left,right]=ends.map(e=>e.startPoint.x),p={kind:holes.length?'flange':'sleeve',outer:cs[0].radius*2,bore:center[1].radius*2,height:right-left}
 ok(left>x+p.outer/2||right<x-p.outer/2)
 if(holes.length){
 Object.assign(p,{count:holes.length,pitch:2*rad(holes[0]),hole:holes[0].radius*2,angle:Math.min(...holes.map(e=>(Math.atan2(e.center.y-y,e.center.x-x)*180/Math.PI+360)%360))})
 for(let [u,v] of bolts(p))ok(holes.some(e=>near(e.radius*2,p.hole)&&near(e.center.x-x,u)&&near(e.center.y-y,v)),'孔阵列不等分或孔径不一致')
 }
 let ys=elevations(p)
 ok(ends.every(({startPoint:a,endPoint:b})=>near(Math.min(a.y,b.y),y-p.outer/2)&&near(Math.max(a.y,b.y),y+p.outer/2)))
 ok(ls.length===ys.length+2&&ys.every(z=>ls.some(({startPoint:a,endPoint:b})=>near(Math.min(a.x,b.x),left)&&near(Math.max(a.x,b.x),right)&&near(a.y,y+z)&&near(b.y,y+z))),'两视图不一致或缺少通孔边界')
 return p
}
async function roundBuild(r,p){
 let centers=bolts(p)
 let solid=r.makeCylinder(p.outer/2,p.height)
 for(let [x,y,d] of [[0,0,p.bore],...centers.map(([x,y])=>[x,y,p.hole])])solid=solid.cut(r.makeCylinder(d/2,p.height+2,[x,y,-1]))
 let blob=solid.blobSTEP(),q=await r.importSTEP(blob),volume=r.measureVolume(q),b=q.boundingBox.bounds,size=b[1].map((x,i)=>x-b[0][i]),expected=Math.PI*p.height/4*(p.outer**2-p.bore**2-centers.length*(p.hole||0)**2)
 if(!(Math.abs(volume-expected)<Math.max(.0001,expected*1e-7)&&size.every((v,i)=>Math.abs(v-[p.outer,p.outer,p.height][i])<.0001)))throw Error('STEP 回读不匹配')
 return {q,blob,report:{size,volume,expected,centers}}
}
if(typeof module!=='undefined')module.exports={roundBuild,roundDXF,inferRound}
