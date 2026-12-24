function review(kind,p,policy={}){
 const checks=[],quotes=[],processNotes=[],metrics={}
 if(kind==='shaft'&&p.keyLength){
 metrics.keyDepthWidth=p.keyDepth/p.keyWidth
 metrics.remainingSection=p.diameters[0]-p.keyDepth
 processNotes.push('直角槽端需确认刀具可达性、端部圆角和退刀空间；未建刀具圆弧。')
 }else if(['cover','housing'].includes(kind)){
 metrics.minLigament=Math.min((p.outer-p.pitch-p.hole)/2,(p.pitch-p.hole-p.boss)/2,p.pitch*Math.sin(Math.PI/p.count)-p.hole)
 metrics.drillAspect=p.base/p.hole
 metrics.hubWall=(p.boss-p.bore)/2
 processNotes.push('最小孔边距仅按平面计算。需复核夹持、螺栓头及刀具空间。')
 }else if(kind==='assembly'){
 metrics.minGap=p.bore-p.shaft-p.shaftTol-p.boreTol
 processNotes.push('仅检查同轴轴套的直径间隙，未计温升或形位偏差。')
 }else if(['impeller','guide','volute'].includes(kind)){
 processNotes.push('需补充水力设计、最小壁厚、铸造拔模和工艺验证。')
 }
 for(let r of policy.rules||[]){
 let v=({...p,...metrics})[r.field]
 let ready=Number.isFinite(v)&&Number.isFinite(r.min)&&Number.isFinite(r.max)&&r.max>=r.min&&r.kind===kind&&[r.source,r.clause,r.approvedBy,r.edition].every(s=>typeof s==='string'&&s.trim())
 checks.push({...r,value:v,status:!ready?'待核实':v<r.min||v>r.max?'越界':'范围内'})}
 for(let item of policy.options||[]){
 let {unit,setup,extra,part,source}=item,n=policy.quantity
 let valid=part&&source&&item.compatible===true&&item.kind===kind&&Number.isInteger(n)&&n>0&&[unit,setup,extra].every(x=>Number.isFinite(x)&&x>=0)&&checks.length>0&&checks.every(x=>x.status==='范围内')
 quotes.push({part,source,eligible:!!valid,perUnit:valid?unit+extra+setup/n:null})}
 return {metrics,processNotes,checks:checks.length?checks:['未提供标准依据，暂不判定'],quotes:quotes.sort((a,b)=>(a.perUnit??Infinity)-(b.perUnit??Infinity)),release:false,notice:'输入条款和报价需人工核实。改型后重新确认互换性。非国标合格或生产放行结论。'}
}
module.exports=review
