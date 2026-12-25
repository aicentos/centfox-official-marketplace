const linked=process.argv[4]?require("./linked.cjs")(process.argv[4]):null
const P=linked?linked.parameters:{impeller:90,angle:22,gap:.1,trim:false,...JSON.parse(process.argv[3]||'{}')}
if(!linked&&(Object.keys(P).length!==4||typeof P.trim!=='boolean'||![[P.impeller,85,95],[P.angle,18,26],[P.gap,.01,1]].every(([v,l,h])=>Number.isFinite(v)&&v>=l&&v<=h)))throw Error('参数越界')
const fs=require('fs'), req=require('module').createRequire(require.resolve('./design.cjs')), r=req('./vendor/replicad')
async function main(){
const oc=await req('./vendor/replicad-opencascadejs')(); r.setOC(oc)
let parts=[],blue='#126398',light='#197cb4',black='#202c39',gray='#38495a',silver='#becbd3',gold='#d6a45e',O=[0,0,68],X=[1,0,0],Z=[0,0,1]
function add(name,shape,color=blue){parts.push({name:name+' '+(parts.length+1),shape,color});return shape}
const ax=(x,R,h,y=0,z=68)=>r.makeCylinder(R,h,[x,y,z],X),up=(x,z,R,h,y=0)=>r.makeCylinder(R,h,[x,y,z]),box=(x,y,z,l,w,h,f)=>{let s=r.makeBox([x,y,z],[x+l,y+w,z+h]);return f?s.fillet(f):s}
function hex(x,y,z,R,h,dir=X,n=6){
let s=r.draw([R,0]);for(let i=1;i<n;i++)s.lineTo([R*Math.cos(i*2*Math.PI/n),R*Math.sin(i*2*Math.PI/n)])
let q=s.close().sketchOnPlane('XY').extrude(h)
if(dir===X)q=q.rotate(90,[0,0,0],[0,1,0])
return q.translate([x,y,z])}
const ring=(a,b,c,d)=>ax(a,b,c).cut(ax(a-1,d,c+2))
if(linked)await linked.head({add,ax,box,ring,hex,light,gold,gray,silver})
else{
let cap=ring(32,58,10,13).fillet(.8)
for(let i=0;i<4;i++){let a=Math.PI*(i+.5)/2;cap=cap.cut(ax(31,3.5,12,48*Math.cos(a),68+48*Math.sin(a)))}
add('Pump cover',cap,light)
add('Inlet',ax(0,21,13).fillet(1.3).fuse(ax(11,18,21)).cut(ax(-1,15,34)),blue)
add('Inlet liner',ax(0,15,32).cut(ax(-1,13,34)),gold)
for(let i=0;i<4;i++){
let a=(45+90*i)*Math.PI/180,y=48*Math.cos(a),z=68+48*Math.sin(a)
add('Washer',ax(30.5,7,1.5,y,z),gray);add('Cover bolt',hex(25,y,z,6,5.5).fillet(.45),silver)
add('Web',box(15,-2,85,17,4,18,1.4).cut(ax(14,18,19)).rotate(i*90,O,X),light)
}
add('Seal',ring(42,57,1,50),black)
let body=ax(43,58,36).fillet(4).fuse(up(61,108,17,45)).fuse(up(61,145,21,14).fillet(1.4)).cut(up(61,100,14,61)).cut(ax(42,50,29)).cut(ax(70,17,11))
add('Pump casing',body)
add('Outlet liner',up(61,121,14,38).cut(up(61,120,12,40)),gold)
add('Fill boss',up(61,117,9,9,-29).cut(ax(43,58,36)))
add('Fill plug',hex(61,-29,126,8,6,Z).fillet(.6),gold)
}
add('Adapter',ring(79,46,17,18).fillet(2))
add('End bell',ring(96,54,15,19).fillet(2),light)
add('Stator',ring(111,47,95,42))
for(let i=0;i<32;i++){
let a=i*11.25
if(Math.min(a,360-a)<34||Math.abs(a-180)<33)continue
let fin=box(112,-1.5,114,93,3,11,1.35).cut(ax(111,47,95)).rotate(a,O,X)
if(P.trim&&Math.abs(a-180)<60)fin=fin.cut(box(128,-100,-20,100,200,200))
if(linked&&Math.abs(a-180)<60){
 for(let [x,l] of [[112,16],[186,19]])add('Cooling fin',box(x,-1.5,114,l,3,11,1.35).cut(ax(111,47,95)).rotate(a,O,X),light)
}else add('Cooling fin',fin,light)
}
add('Rear bell',ring(206,54,12,19).fillet(2),light)
add('Fan rim',ring(218,57,5,50).fillet(1),gray)
add('Fan cowl',ax(223,56,34).fillet(6).cut(ax(222,49,25)).cut(ax(246,46,14)),black)
add('Fan recess',ring(247,46,1,44),'#0b141d')
for(let R=13;R<=45;R+=6)add('Grille ring',ax(250,R,6).cut(ax(249,R-2,8)).fillet(.55),gray)
add('Fan hub',ax(248,11,9).fillet(1),gray)
for(let i=0;i<8;i++)add('Grille spoke',box(248,-1.4,78,2,2.8,linked?35.8:P.trim?35.5:36).cut(ax(247,11,5)).rotate(i*45,O,X),gray)
for(let y of [-1,1]){
let foot=box(108,y*53-14,0,98,28,8,2)
for(let x of [123,191])foot=foot.cut(up(x,-1,5,10,y*55))
add('Mounting foot',foot,light)
let bracket=box(129,-12,-8,56,24,68,2).rotate(y*40,[129,0,68],X).cut(ax(111,47,95)).cut(box(90,-100,-50,130,200,58))
add('Motor support',bracket)
}
add('Terminal pedestal',box(122,-25,104,70,50,17,2).cut(ax(111,47,95)),blue)
add('Terminal box',box(113,-35,121,88,70,30,5).cut(box(117,-31,125,80,62,30,3)),black)
add('Lid seal',box(112,-36,151,90,72,2).cut(box(117,-31,150,80,62,5)),gray)
add('Lid',box(111,-37,153,92,74,9,4),black)
for(let x of [120,194])for(let y of [-28,28])add('Lid screw',up(x,162,3.4,1.8,y).fillet(.65).cut(box(x-4,y-.55,163,8,1.1,2)),silver)
add('Gland nut',hex(201,0,136,12,9).fillet(.6),gray)
add('Cable gland',ax(210,9,13,0,136).fillet(2).cut(ax(217,5,10,0,136)),black)
add('Gland collar',hex(212,0,136,10.5,6,X,10).fillet(.6).cut(ax(211,9,8,0,136)),gray)

const copper='#c67944',teal='#0d958f'
if(linked)add('Shaft',ax(63,7.5,181),silver)
else{
add('Shaft',ax(47,7.5,197).fillet(.7),silver)
add('Impeller',ring(61,P.impeller/2,4,7.5),gold)
add('Pump hub',ring(48,13,13,7.5),gold)
for(let i=0;i<8;i++)add('Vane',box(49,-1.5,80,12,3,P.impeller/2-13,.7).rotate(P.angle,[55,0,81],X).cut(ax(48,13,15)).rotate(i*45,O,X),gold)
add('Nut',hex(43,0,68,10,4),silver)
}
add('Seal seat',ring(71,17,8,8),teal)
add('Seal face',ring(79,16,5,7.5),black)
for(let i=0;i<4;i++)add('Seal spring',ring(85+i*2.5,13,1.6,10).fillet(.55),silver)
for(let a of [98,206]){
add('Bearing outer',ring(a,19,11,15),silver)
add('Bearing inner',ring(a,11,11,7.5),silver)
add('Bearing shield',ring(a+1,15,9,11),teal)}
add('Stator core',ring(116,41,84,31),gray)
add('Rotor',ring(119,24,78,7.5),silver)
for(let a of [114,197])add('Rotor end',ring(a,24,5,7.5),gray)
for(let i=0;i<16;i++)add('Coil',box(112,-4,94,92,8,7,2).cut(ring(111,42,95,31)).rotate(i*22.5,O,X),copper)
add('Cooling hub',ring(221,14,22,7.5),black)
for(let i=0;i<9;i++)add('Fan blade',box(225,-2,80,14,4,33,1).rotate(24,[232,0,80],Z).cut(ax(220,14,28)).rotate(i*40,O,X),teal)
add('Capacitor',ax(124,10.5,61,14,137),silver)
add('Connector',box(129,-25,125,51,19,10,1),teal)
for(let x of [138,154,170])add('Contact',up(x,135,4,5,-15),gold)
if(linked){
 const lift=P.axis-68
 parts.forEach(p=>p.shape=p.shape.translate([0,0,lift]))
 for(let y of [-1,1]){
 let pad=box(108,y*53-14,0,98,28,lift,1)
 for(let x of [123,191])pad=pad.cut(up(x,-1,5,lift+2,y*55))
 add('Raised foot',pad,gray)
 }
}
const path=require('path'),out=path.resolve(process.argv[2]||'H37-output')
fs.mkdirSync(out)
let file=path.join(out,'H37.step')
fs.writeFileSync(file,Buffer.from(await r.exportSTEP(parts).arrayBuffer()))
let back=await r.importSTEP(new Blob([fs.readFileSync(file)])),valid=new oc.BRepCheck_Analyzer(back.wrapped,true,false,false).IsValid(),vol=r.measureVolume(back),src=parts.reduce((s,p)=>s+r.measureVolume(p.shape),0),solids=[...r.iterTopo(back.wrapped,'solid')].length
let vols=[...r.iterTopo(back.wrapped,"solid")].map(t=>r.measureVolume(r.cast(t)));console.log(vols.reduce((a,b)=>a+b,0));parts.forEach(({shape,name},i)=>{let d=r.measureVolume(shape)-vols[i];if(Math.abs(d)>0.4)throw Error(name+" "+d)})
console.log({valid,src,vol,solids,n:parts.length})
if(!valid||Math.abs(vol-src)>src*1e-5||solids!==parts.length)throw Error('STEP check')
let data=parts.map(({shape,color,name})=>{let {vertices,triangles,normals}=shape.mesh({tolerance:.07,angularTolerance:.16});return {key:name.replace(/ [0-9]+$/,''),color,v:vertices,t:triangles,n:normals}})
fs.writeFileSync(path.join(out,'mesh.json'),JSON.stringify(data,(k,v)=>typeof v==='number'?+v.toFixed(5):v))
const audit=await require('./audit.cjs')(out,JSON.parse(fs.readFileSync(path.join(out,'mesh.json'))),P,oc,back)
require('./finish.cjs')(out)
if(linked&&audit.errors.length)throw Error('存在未完成的精算')
}
main().catch(e=>{console.error(e);process.exit(1)})
