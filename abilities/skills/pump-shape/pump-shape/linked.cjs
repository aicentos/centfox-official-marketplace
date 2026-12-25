const fs=require('fs'),path=require('path'),crypto=require('crypto'),r=require('./vendor/replicad')
function load(dir){
 const file=n=>path.join(dir,n),json=n=>JSON.parse(fs.readFileSync(file(n)))
 const g=json('geometry.json'),d=json('design.json'),p=json('profiles.json')
 const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(file(f))).digest('hex')
 if(hash('profiles.json')!==g.profile_id)throw Error('轮廓标识不一致')
 for(let name of ['design.json','volute.step','impeller.step','fluid.step','hydraulic.step'])
 if(hash(name)!==g.sha256[name])throw Error('输入文件已变更 '+name)
 if(d.D_mm!==p.R*2||d.width_mm!==p.w||p.bore!==7.5||p.plate!==4||p.blades.length!==d.blades||!(p.R>=40&&p.R<=57.5&&p.w>=4&&p.w<=16))throw Error('超出 V15 接口范围')
 const R=p.R,w=p.w,H=R+47,F=63-w
 const parameters={linked:true,impeller:2*R,gap:.1,profile:g.profile_id,axis:H,width:w,blades:d.blades,sweep:d.sweep_deg,coverOD:2*(R+41),boltPCD:2*(R+34),shaftLength:181,front:F,dischargeZ:H+R+55,flow:d.flow_m3h,rpm:d.rpm,ratedTorque:d.shaft_W*30/(Math.PI*d.rpm)}
 async function solid(name,volume){
  let shape=await r.importSTEP(new Blob([fs.readFileSync(file(name+'.step'))]))
  if(Math.abs(r.measureVolume(shape)-volume)>.01)throw Error('体积不符 '+name)
  return shape.rotate(-90,[0,0,0],[0,1,0]).rotate(90,[0,0,0],[1,0,0]).translate([63,0,68])
 }
 async function head({add,ax,box,ring,hex,light,gold,gray,silver}){
  const B=R+34,holes=[]
  for(let i=0;i<6;i++){let a=i*Math.PI/3;holes.push([B*Math.cos(a),68+B*Math.sin(a)])}
  function cover(x,t){
   let q=ax(x,R+41,t).fuse(box(x,-R-27,68,t,26,R+35))
   for(let [y,z] of holes)q=q.cut(ax(x-1,3.4,t+2,y,z))
   return q
  }
  add('Pump cover',cover(F-8,8).cut(ax(F-9,11,11)).cut(ax(F-.6,R+2,2)),light)
  add('Inlet',ax(0,21,13).fillet(1.3).fuse(ax(11,18,F-19)).cut(ax(-1,15,F)))
  add('Inlet liner',ring(0,15,F-8,11),gold)
  for(let [y,z] of holes){
   add('Tie bolt',ax(F-8,3,92-F,y,z).fuse(hex(F-13,y,z,5.6,5)),silver)
   add('Tie nut',hex(79,y,z,5.6,5).cut(ax(78,3,7,y,z)),gray)
   add('Spacer',ax(F,5,67-F,y,z).cut(ax(F-1,3.4,69-F,y,z)),gray)
  }
  add('Pump casing',await solid('volute',g.volute_mm3))
  add('Rear plate',cover(67,12).cut(ax(66,8.5,15)).cut(ax(71,17,10)).cut(ax(66,R+2,1.6)),light)
  add('Delivery',box(F-4,-R-27,68+R+35,75-F,26,20).cut(box(F,-R-23,68+R+34,67-F,18,22)))
  add('Impeller',await solid('impeller',g.impeller_mm3),gold)
 }
 return {parameters,head}
}
module.exports=load
