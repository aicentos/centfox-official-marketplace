const {validate}=require('./design.cjs')
function views(k,p){
 validate(k,p)
 let rows=[],line=(x,y,u,v)=>rows.push([x,y,u,v]),circle=(x,y,d)=>rows.push([x,y,d/2])
 if(k==='shaft'){
 let x=0,R=Math.max(...p.diameters)/2,off=2*R+20,L=p.lengths.reduce((a,b)=>a+b)
 for(let c of [0,-off]){
 x=0
 p.diameters.forEach((d,i)=>{
 let r=d/2,l=p.lengths[i],s=Math.max(d,p.diameters[i-1]||0)/2
 line(x,c-s,x,c+s)
 for(let sign of [-1,1])line(x,c+sign*r,x+l,c+sign*r)
 x+=l})
 let t=p.diameters.at(-1)/2;line(x,c-t,x,c+t)}
 for(let d of new Set(p.diameters))circle(L+20+R,0,d)
 if(p.keyLength){
 let a=p.keyStart,b=a+p.keyLength,t=p.diameters[0]/2-p.keyDepth,w=p.keyWidth/2
 line(a,t,b,t)
 for(let x of [a,b]){line(x,t,x,p.diameters[0]/2);line(x,-off-w,x,-off+w)}
 for(let y of [-off-w,-off+w])line(a,y,b,y)}
 }else{
 let {outer:D,bore:d,boss:B,base:t,rise:h,pitch:P,hole:H,count:n}=p,l=D/2+25,m=l+t,u=m+h
 for(let v of [D,d,B])circle(0,0,v)
 let ys=[]
 for(let i=0;i<n;i++){let a=i*2*Math.PI/n,y=P*Math.sin(a)/2;circle(P*Math.cos(a)/2,y,H)
 for(let v of [y-H/2,y+H/2])if(!ys.some(w=>Math.abs(w-v)<1e-6))ys.push(v)}
 for(let v of ys)line(l,v,m,v)
 for(let j of [-.5,.5]){line(l,D*j,m,D*j);line(m,B*j,u,B*j);line(l,d*j,u,d*j)}
 for(let x of [l,m,u]){let v=x===u?B:D;line(x,-v/2,x,v/2)}
 }
 return rows
}
function dxf(k,p){
 let a=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 for(let [x,y,u,v] of views(k,p)){
 let c=v===undefined;a.push(0,c?'CIRCLE':'LINE',100,'AcDbEntity',8,c?'FRONT':'TOP',100,c?'AcDbCircle':'AcDbLine',10,x,20,y,30,0)
 if(c)a.push(40,u);else a.push(11,u,21,v,31,0)}
 return a.concat([0,'ENDSEC',0,'EOF','']).join('\r\n')
}
function infer(k,db){
 function ok(x){if(!x)throw Error('视图、单位或图元冲突，限本版简化投影约定')}
 const near=(a,b)=>Math.abs(a-b)<1e-5
 ok(['shaft','cover','housing'].includes(k)&&db.header.INSUNITS===4&&db.entities.length<300)
 let cs=[],ls=[]
 for(let e of db.entities){
 ok(!e.thickness&&(e.extrusionDirection?.z??1)>.99999)
 if(e.type==='CIRCLE'){ok(!e.center.z);cs.push([e.center.x,e.center.y,e.radius])}
 else {ok(e.type==='LINE'&&!e.startPoint.z&&!e.endPoint.z)
 let a=e.startPoint,b=e.endPoint;ok(near(a.x,b.x)||near(a.y,b.y));ls.push([Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(a.x,b.x),Math.max(a.y,b.y)])}}
 ok(cs.length&&ls.length)
 cs.sort((a,b)=>b[2]-a[2])
 let [cx,cy,R]=cs[0],x0=Math.min(...ls.map(l=>l[0])),p,dx,dy=cy
 let vs=ls.filter(([x,y,u])=>near(x,u)).sort((a,b)=>a[0]-b[0])
 if(k==='shaft'){
 dx=x0
 let xs=vs.filter(([x,y,u,v])=>near((y+v)/2,cy)).map(l=>l[0])
 ok(xs.length>=3)
 let lengths=[],diameters=[]
 for(let i=1;i<xs.length;i++){
 let a=xs[i-1],b=xs[i],lines=ls.filter(([x,y,u])=>near(x,a)&&near(u,b))
 ok(lines.length===4);lengths.push(b-a);diameters.push(2*(Math.max(...lines.map(l=>l[1]))-cy))}
 let key=ls.filter(([x,y,u,v])=>x>x0+1e-5&&u<xs[1]-1e-5&&near(y,v)).sort((a,b)=>b[1]-a[1])
 ok(!key.length||key.length===3)
 let [a,b,c]=key
 p={lengths,diameters,keyStart:a?a[0]-dx:0,keyLength:a?a[2]-a[0]:0,keyWidth:a?b[1]-c[1]:0,keyDepth:a?cy+diameters[0]/2-a[1]:0}
 }else{
 dx=cx;let centre=cs.filter(([x,y])=>near(x,cx)&&near(y,cy)),holes=cs.filter(c=>!centre.includes(c))
 ok(centre.length===3&&holes.length>=3&&vs.length===3)
 p={outer:R*2,boss:centre[1][2]*2,bore:centre[2][2]*2,base:vs[1][0]-x0,rise:vs[2][0]-vs[1][0],count:holes.length,hole:holes[0][2]*2,pitch:2*Math.hypot(holes[0][0]-cx,holes[0][1]-cy)}
 }
 let offset=k==='shaft'?cx-dx-p.lengths.reduce((a,b)=>a+b)-R-20:x0-cx-R-25
 let actual=ls.concat(cs)
 for(let row of views(k,p)){
 let c=row.length===3
 row=row.map((v,i)=>c&&i===2?v:i%2?v+dy:v+dx+((k==='shaft')===c?offset:0))
 let n=actual.findIndex(e=>e.length===row.length&&row.every((v,i)=>near(v,e[i])))
 ok(n>=0);actual.splice(n,1)}
 ok(!actual.length);return p
}
module.exports={infer,dxf,views}
