const r=require('./vendor/replicad'),init=require('./vendor/replicad-opencascadejs'),parts=require('./parts.json')
function ok(x,msg='参数超出范围'){if(!x)throw Error(msg)}
const z=[0,0,1],origin=[0,0,0],rad=t=>t*Math.PI/180
function validate(k,p){
 ok(Object.hasOwn(parts,k)&&p&&Object.keys(p).length===Object.keys(parts[k]).length,'零件类型或参数不匹配')
 for(let key of Object.keys(parts[k])){
 let arr=Array.isArray(parts[k][key])
 ok(Array.isArray(p[key])===arr&&(!arr||p[key].length>=2&&p[key].length<=12)&&[p[key]].flat().every(v=>Number.isFinite(v)&&Math.abs(v)<=3000&&(['wrap','twist'].includes(key)||v>=0)),key+' 无效')
 }
 if('count' in p)ok(Number.isInteger(p.count)&&p.count>=3&&p.count<=24,'数量须为3至24的整数')
 if(k==='shaft'){
 let {lengths:l,diameters:d,keyStart:a,keyLength:b,keyWidth:w,keyDepth:t}=p
 ok(l.length===d.length&&l.every(v=>v>0)&&d.every((v,i)=>v>0&&v!==d[i-1]),'轴段长度和直径需成对，相邻直径应不同')
 if(b||w||t||a)ok(a>0&&b>0&&a+b<l[0]&&w>0&&t>0&&t<d[0]/2&&w*w<4*t*(d[0]-t),'矩形键槽须位于第一轴段且槽底完整')
 }else if(['cover','housing'].includes(k)){
 ok(p.base*p.rise*p.hole*p.bore>0&&p.bore<p.boss&&p.boss<p.pitch-p.hole&&p.pitch+p.hole<p.outer&&p.pitch*Math.sin(Math.PI/p.count)>p.hole,'检查止口、内外壁及螺栓孔间距')
 }else if(k==='assembly')ok(p.shaft*p.bore*p.sleeveLength>0&&p.outer>p.bore&&p.length>=p.sleeveLength&&p.shaftTol<p.shaft&&p.boreTol<p.bore,'装配尺寸无效')
 else if(k==='volute')ok(p.sweep>=90&&p.sweep<=330&&p.wall*p.inlet*p.outlet>0&&p.radius>p.outlet+p.wall&&p.outlet>=p.inlet&&p.growth>0,'蜗壳截面或包角无效')
 else ok(p.outer>p.inner&&p.inner>p.bore&&p.bore*p.plate*p.height*p.thickness>0&&Math.abs(p.twist)<=35&&Math.abs(p.wrap)<=80&&p.thickness*2<p.inner*Math.sin(Math.PI/p.count)&&p.height>1,'叶片几何参数无效')
}
async function design(k,p){
 validate(k,p);const oc=await init();r.setOC(oc)
 const cyl=(d,h,x=0,y=0,t=0)=>r.makeCylinder(d/2,h,[x,y,t]), ring=(d,b,h)=>cyl(d,h).cut(cyl(b,h+2,0,0,-1))
 let s,expected,fit
 if(k==='shaft'){
 let x=0;expected=0
 p.lengths.forEach((l,i)=>{let d=p.diameters[i],e=r.makeCylinder(d/2,l,[x,0,0],[1,0,0]);s=i?s.fuse(e):e;expected+=Math.PI*d*d*l/4;x+=l})
 if(p.keyLength){let a=p.keyStart,b=p.keyWidth/2,R=p.diameters[0]/2
 s=s.cut(r.makeBox([a,-b,R-p.keyDepth],[a+p.keyLength,b,R+1]))
 expected-=p.keyLength*(b*Math.sqrt(R*R-b*b)+R*R*Math.asin(b/R)-2*b*(R-p.keyDepth))}
 }else if(['cover','housing'].includes(k)){
 s=ring(p.outer,p.bore,p.base).fuse(ring(p.boss,p.bore,p.rise).translate([0,0,p.base]))
 for(let i=0;i<p.count;i++){let a=2*Math.PI*i/p.count;s=s.cut(cyl(p.hole,p.base+2,p.pitch*Math.cos(a)/2,p.pitch*Math.sin(a)/2,-1))}
 expected=Math.PI/4*((p.outer**2-p.bore**2-p.count*p.hole**2)*p.base+(p.boss**2-p.bore**2)*p.rise)
 }else if(k==='assembly'){
 let a=cyl(p.shaft,p.length),b=ring(p.outer,p.bore,p.sleeveLength).translate([0,0,(p.length-p.sleeveLength)/2])
 let gap=p.bore-p.shaft,t=p.shaftTol+p.boreTol
 fit={diameterGap:gap,min:gap-t,max:gap+t,overlapMM3:r.measureVolume(a.intersect(b))}
 ok(fit.min>1e-7&&fit.overlapMM3<1e-6,'间隙配合检查未通过 '+JSON.stringify(fit))
 s=r.makeCompound([a,b])
 }else if(k==='volute'){
 function body(extra){
 let loft=new oc.BRepOffsetAPI_ThruSections(true,false,1e-6);loft.CheckCompatibility(false)
 let wires=Array.from({length:25},(_,i)=>{let t=i/24,angle=t*p.sweep
 let wire=r.drawCircle((p.inlet+t*(p.outlet-p.inlet))/2+extra).sketchOnPlane('XZ').wire.translate([p.radius+t*p.growth,0,0]).rotate(angle,origin,z);loft.AddWire(wire.wrapped);return wire})
 loft.Build();return r.cast(loft.Shape())}
 s=body(p.wall).cut(body(0))
 }else{
 s=ring(p.outer,p.bore,p.plate)
 function profile(t){
 let pts=[]
 for(let sign of [1,-1])for(let j=0;j<=20;j++){
 let u=(sign===1?j:20-j)/20,R=(p.inner+u*(p.outer-p.inner))/2,a=rad(u*p.wrap+t*p.twist)+sign*p.thickness/(2*R)
 pts.push([R*Math.cos(a),R*Math.sin(a)])}
 let pen=r.draw(pts[0]);pts.slice(1).forEach(q=>pen.lineTo(q))
 return pen.close().sketchOnPlane('XY',p.plate-.05+t*(p.height+.05))}
 let blade=profile(0).loftWith([profile(.5),profile(1)],{ruled:false})
 for(let i=0;i<p.count;i++)s=s.fuse(blade.clone().rotate(i*360/p.count,origin,z))
 }
 const step=Buffer.from(await s.blobSTEP().arrayBuffer()),q=await r.importSTEP(new Blob([step])),volume=r.measureVolume(q),box=q.boundingBox.bounds,size=box[1].map((v,i)=>v-box[0][i])
 const check=new oc.BRepCheck_Analyzer(q.wrapped,true,false,false)
 ok(check.IsValid()&&volume>0&&Math.abs(volume-r.measureVolume(s))<Math.max(.01,volume*1e-5),'STEP 形体或体积不通过')
 if(expected)ok(Math.abs(volume-expected)<Math.max(.001,expected*1e-6),'独立体积不匹配')
 let {vertices,triangles}=q.mesh({tolerance:.15,angularTolerance:.25})
 return {step,report:{volume,expected,size,fit},mesh:{vertices,triangles}}
}
module.exports={validate,design}
