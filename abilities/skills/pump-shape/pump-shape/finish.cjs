const fs=require('fs'),path=require('path')
function finish(dir){
 const read=n=>JSON.parse(fs.readFileSync(path.join(dir,n+'.json')))
 const a=read('audit'),data=read('mesh'),file=path.join(dir,'H37')
 let old=path.join(__dirname,'../reference.json')
 if(!a.params.linked&&fs.existsSync(old))a.ref=JSON.parse(fs.readFileSync(old))
 require('./assembly.cjs')(data,file,a.params.linked?'V15 · Ø'+a.params.impeller+' 水力整机试装':'H37 · V12 卧式家用泵',a)
 const csv=(name,head,rows)=>fs.writeFileSync(file+name+'.csv','\ufeff'+head+'\r\n'+rows.map(row=>row.map(x=>typeof x==='number'?+x.toFixed(6):x).join(',')).join('\r\n'))
 csv('-sizes','编号,组,名称,类型,X_mm,Y_mm,Z_mm,Xmin,Ymin,Zmin,Xmax,Ymax,Zmax,体积_mm3,长厚比,重合顶点退化面,排除退化后异常边数,Sculta水密,相对原版体积变化_mm3',a.meta.map((m,i)=>[m.id,data[i].group,data[i].name,data[i].type,...m.size,...m.bounds.flat(),m.volume,m.aspect,m.collapsed,m.boundary,m.watertight??'未检',a.ref?m.volume-a.ref.volumes[i]:'']))
 if(a.params.linked){
 const count=new Map()
 data.forEach((o,i)=>{
 let m=a.meta[i],key=o.key+'|'+m.volume.toFixed(3)
 if(!count.has(key))count.set(key,{o,ids:[],vol:0})
 let entry=count.get(key);entry.ids.push(m.id);entry.vol+=m.volume
 })
 csv('-bom','分组,首件,分类,数量,对象号,合计体积_mm3,备注',[...count.values()].map(({o,ids,vol})=>[o.group,o.name,o.type,ids.length,ids.join(' / '),vol,'按类别与体积归组·非采购清单']))
 const param=a.params
 const distance=(left,right)=>{
 let i=data.findIndex(o=>o.key===left),j=data.findIndex(o=>o.key===right)
 return a.pairs.find(q=>q.i===Math.min(i,j)&&q.j===Math.max(i,j))?.d??null
 }
 const checks={front_mm:distance('Pump cover','Impeller'),rear_mm:distance('Impeller','Rear plate'),volute_mm:distance('Pump casing','Impeller'),shaft_mm:distance('Impeller','Shaft')}
 fs.writeFileSync(path.join(dir,'interfaces.json'),JSON.stringify({param,checks,size_mm:a.dimensions,solids:data.length,overlaps:a.pairs.filter(q=>q.status==='重叠').length,errors:a.errors.length,release:false},null,2))
 }
 const label=i=>data[i].id+' '+data[i].name
 csv('-pairs','对象A,对象B,结果,最短距离_mm,公共体积_mm3,Sculta',a.pairs.concat(a.errors).map(p=>[label(p.i),label(p.j),p.status||'计算失败',p.d,p.v,p.code]))
}
module.exports=finish
if(require.main===module)finish(process.argv[2])
