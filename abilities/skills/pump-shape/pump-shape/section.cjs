function loops(es){
 const xy=p=>[p.x,p.y],near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6
 let groups=new Map,ans=[]
 for(let e of es){
 if(!['ARC','LINE'].includes(e.type)||e.extrusionDirection?.z<.99999||e.startPoint?.z||e.endPoint?.z||e.center?.z)continue
 let a,b,m
 if(e.type==='LINE'){a=xy(e.startPoint);b=xy(e.endPoint)}
 else{let u=e.startAngle,v=e.endAngle;if(v<u)v+=2*Math.PI
 let point=t=>[e.center.x+e.radius*Math.cos(t),e.center.y+e.radius*Math.sin(t)]
 a=point(u);b=point(v);m=point((u+v)/2)}
 if(!near(a,b)){if(!groups.has(e.layer))groups.set(e.layer,[]);groups.get(e.layer).push({a,b,m,h:e.handle,arc:m?[e.center.x,e.center.y,e.radius,e.startAngle,e.endAngle]:null})}}
 for(let edges of groups.values()){
 let unused=new Set(edges)
 while(unused.size){
 let start=unused.values().next().value,chain=[start];unused.delete(start)
 let end=start.b
 while(!near(end,start.a)){
 let next=[...unused].filter(i=>near(i.a,end)||near(i.b,end))
 if(next.length!==1)break
 let i=next[0];unused.delete(i);if(near(i.b,end))i={...i,a:i.b,b:i.a}
 chain.push(i);end=i.b}
 if(near(end,start.a)&&chain.length>=2)ans.push(chain)
 }}
 return ans.sort((a,b)=>b.length-a.length)
}
function section(r,chain,depth){
 if(!Number.isFinite(depth)||depth<=0||depth>5000)throw Error('请输入有效的拉伸深度')
 let pen=r.draw(chain[0].a)
 chain.forEach((e,i)=>{let b=i===chain.length-1?chain[0].a:e.b;pen=e.m?pen.threePointsArcTo(b,e.m):pen.lineTo(b)})
 return pen.close().sketchOnPlane('XY').extrude(depth)
}
function sectionDXF(chain,depth,box,holes=[]){
 let a=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES'],id=256
 function entity(k,l){a.push(0,k,5,(id++).toString(16),100,'AcDbEntity',8,l,100,k==='LINE'?'AcDbLine':'AcDbCircle')}
 function line([x,y],[u,v],l){entity('LINE',l);a.push(10,x,20,y,30,0,11,u,21,v,31,0)}
 for(let e of chain)if(e.arc){let [x,y,r,s,t]=e.arc;entity('ARC','PROFILE');a.push(10,x,20,y,30,0,40,r,100,'AcDbArc',50,s*180/Math.PI,51,t*180/Math.PI)}else line(e.a,e.b,'PROFILE')
 for(const h of holes){entity('CIRCLE','PROFILE');a.push(10,h.x,20,h.y,30,0,40,h.d/2)}
 let [[x,y],[u]]=box,j=y-15,k=j-depth,ps=[[x,j],[u,j],[u,k],[x,k]]
 ps.forEach((p,i)=>line(p,ps[(i+1)%4],'DEPTH'))
 return a.concat([0,'ENDSEC',0,'EOF','']).join('\r\n')
}
if(typeof module!=='undefined')module.exports={loops,section,sectionDXF}
