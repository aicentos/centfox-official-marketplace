const fs=require('fs'),path=require('path'),cp=require('child_process')
function confirm(src,dir){
 const file=n=>path.join(dir,n),get=n=>JSON.parse(fs.readFileSync(file(n)))
 const source=require('./linked.cjs')(src).parameters
 const info=get('interfaces.json'),audit=get('audit.json'),cad=get('H37-cad.json')
 const q=info.checks
 if(source.profile!==info.param.profile||audit.tested+audit.excluded!==info.solids*(info.solids-1)/2||info.errors||info.overlaps||[q.front_mm,q.rear_mm,q.volute_mm,q.shaft_mm].some((v,i)=>!Number.isFinite(v)||Math.abs(v-[.6,.6,5,0][i])>.001))throw Error('装配接口或干涉复核不通过，保留结果供复查')
 if(cad.readback.units!==4||!cad.readback.counts.LINE||cad.views.length!==3)throw Error('投影验证失败')
 for(let n of ['geometry.json','design.json'])fs.copyFileSync(path.join(src,n),file(n))
 const power=source.flow/3600*9.80665*get('design.json').rho*get('design.json').target_m
 const report={mechanical:{shaft_OD_mm:15,shaftHole_mm:15,nominalTorque_Nm:source.ratedTorque,frontPocket_mm:.6,rearPocket_mm:.6,installationHeight_mm:source.axis,coverBoltPCD_mm:source.boltPCD,groundClearance_mm:source.axis-source.coverOD/2,portWidth_mm:18,portDepth_mm:source.width+4},targetHydraulic_W:power,minimumEfficiency:power/get('design.json').shaft_W,unverified:['轴向固定与传扭','公差及密封','轴承载荷与寿命','电机选型与散热','整机水力性能与制造'],profile:source.profile,objects:info.solids,dimensions_mm:info.size_mm,clearances:q,sculta:audit.sculta,watertight:audit.meta.filter(m=>m.watertight).length,meshAlerts:audit.meta.filter(m=>m.boundary).length,gaps:audit.pairs.filter(p=>p.status==='间隙'),lines:cad.readback.counts.LINE,reviewOnly:true}
 fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2))
 console.log(JSON.stringify(report))
}
if(require.main===module){
 const [src,dir]=process.argv.slice(2)
 if(!src||!dir||fs.existsSync(dir))throw Error('用法 integrate.cjs 水力方案目录 新整机目录')
 const run=(script,...args)=>cp.execFileSync(process.execPath,[path.join(__dirname,script+'.cjs'),...args],{stdio:'inherit',timeout:900000})
 run('H37',dir,'{}',src)
 run('cad',path.join(dir,'H37.step'),dir)
 confirm(src,dir)
}
module.exports=confirm
