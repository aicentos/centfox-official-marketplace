function startPlus(){
 $('sizes').href=root+'H37-sizes.csv'
 $('home').onclick=library
 setInterval(async()=>{
 if(document.hidden||pending)return
 try{
 const rows=await api('/studio/list')
 if(JSON.stringify(rows)!==JSON.stringify(allrows)){
 await poll();note('项目列表已更新 · 在版本记录中查看')
 }
 }catch{}
 },5000)
}
function imports(){
 return id==='demo'?'示例只读，请先新建项目。':'<p>导入 DWG 或实体 STEP，作为本版参考文件。单个文件不超过 32 MB。</p><input type="file" id="upload" accept=".dwg,.stp,.step">'+btn('解析并保存','upload()',true)+'<div id="docs"></div>'
}
async function saveFile(kind,body,name=''){
 const res=await fetch(root+kind,{method:'POST',headers:{'X-Design':'19','X-Name':encodeURIComponent(name)},body})
 const result=await res.json()
 if(!res.ok)throw Error(result.error)
 note('已保存到版本 '+rev(id));await loadFiles()
}
function upload(){
 const f=$('upload').files[0]
 if(!f||!/[.](dwg|step|stp)$/i.test(f.name)||f.size>33554432)return alert('选择有效文件，限 32 MB')
 note('正在解析文件…');saveFile(/\.dwg$/i.test(f.name)?'dwg':'step',f,f.name).catch(error)
}
function submitTask(){
 if(id==='demo')return alert('请先新建自己的项目')
 saveFile('task',$('prompt').value).catch(error)
}
async function loadFiles(){
 const files=await api(root+'files')
 if($('inbox'))$('inbox').innerHTML='<p>本地任务箱，需在 Codex 中要求助手读取，提交不会自动执行。</p>'+files.filter(f=>f.kind==='task').map(f=>'<div class="card">'+esc(f.text)+btn(f.done?'重新打开':'标为已处理',"saveFile('done','"+f.k+"').catch(error)")+'</div>').join('')
 if(!$('docs'))return
 $('docs').innerHTML=files.filter(f=>f.kind!=='task').map(f=>{
 const a=root+'files/'+f.k+'/'
 let h='<div class="card"><b>'+esc(f.name)+'</b>'
 if(f.kind==='dwg'){
 h+=btn('打开图纸与编辑试件',"plan('"+f.k+"').catch(error)")+'<p>单位 '+(f.units===4?'mm':'待核实')+' · '+Object.values(f.counts).reduce((x,y)=>x+y,0)+' 个图元</p>'+link(a+'info.json','图元分析')+link(a+'input.dwg','原图 DWG')
 if(f.loops)h+='<p>快速拉伸不扣孔，添加孔请打开图纸</p><label>轮廓 1–'+f.loops+'<input id="i'+f.k+'" type="number" value="1"></label><label>深度 mm<input id="d'+f.k+'" type="number"></label>'+btn('生成试件',"extrude('"+f.k+"')")
 }else h+=link(a+'preview.html','三维预览')+link(a+(f.kind==='step'?'input.step':'solid/section.step'),'STEP')+(f.kind==='section'?link(a+'solid/section.dwg','试件 DWG'):'')
 return h+'</div>'
 }).join('')
}
function extrude(source){
 note('正在试建…')
 saveFile('section',JSON.stringify({source,index:+$('i'+source).value,depth:+$('d'+source).value})).catch(error)
}
async function compareCosts(){
 const box=$('compare'),options=allrows.filter(x=>x.id!==id&&x.project===r.project&&x.status==='完成')
 if(!options.length){box.textContent='同一项目有其他版本后可比较报价。';return}
 box.innerHTML='<h3>同项目报价比较</h3><select id="compareId"></select><p id="delta"></p>'
 const sel=$('compareId'),delta=$('delta')
 options.forEach(x=>sel.add(new Option('对比 '+rev(x.id)+' Ø'+x.design.D_mm,x.id)))
 sel.onchange=async()=>{
 const v=sel.value,x=await api('/studio/'+v+'/state');if(sel.value!==v)return
 const keys=Object.keys(r.cost).filter(k=>x.cost[k])
 const cents=keys.reduce((s,k)=>s+Math.round(+r.cost[k].price*100)-Math.round(+x.cost[k].price*100),0)
 delta.textContent=keys.length?'同编号已报价 '+keys.length+' 件，本版差额 ¥'+(cents/100).toFixed(2)+'。请核对规格及报价口径，非整机总差。':'暂无共同报价编号'
 }
 await sel.onchange()
}
async function drawing(){
 const res=await fetch(root+'H37-dim.dxf')
 if(!res.ok)throw Error('该版本没有尺寸图')
 const lines=(await res.text()).trim().split(/\r?\n/),groups={}
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity
 for(let n=0;n<lines.length;){
 const tag=lines[n++],kind=lines[n++]
 if(tag!=='0'||kind!=='LINE')continue
 const t={}
 while(n<lines.length&&lines[n]!=='0'){t[lines[n]]=lines[n+1];n+=2}
 const [x,y,X,Y]=[10,20,11,21].map(i=>Number(t[i]))
 if(![x,y,X,Y].every(Number.isFinite))continue
 xmin=Math.min(xmin,x,X);xmax=Math.max(xmax,x,X);ymin=Math.min(ymin,y,Y);ymax=Math.max(ymax,y,Y)
 ;(groups[t[8]]??=[]).push('M'+x+' '+(-y)+'L'+X+' '+(-Y))
 }
 if(!Number.isFinite(xmin))throw Error('未识别投影线')
 const box=$('library')
 box.innerHTML='<div class="row"><h2>三视图 · '+rev(id)+'</h2><button id="magnify">放大</button><button id="reduce">缩小</button><button onclick="this.closest(\'dialog\').close()">关闭</button></div><p>整机外形尺寸 · mm　投影线与标注均来自本版 DXF</p><div style="overflow:auto;max-height:65vh"><svg style="display:block;width:100%" viewBox="'+[xmin-5,-ymax-5,xmax-xmin+10,ymax-ymin+10].join(' ')+'">'+Object.entries(groups).map(([key,lines])=>'<path fill="none" stroke="'+(key==='LIMIT'?'#b14516':'#123953')+'" stroke-width=".36" d="'+lines.join('')+'"/>').join('')+'</svg></div>'
 let zoom=100
 for(const [k,m] of [['magnify',1.5],['reduce',1/1.5]])$(k).onclick=()=>{zoom=Math.min(600,Math.max(100,zoom*m));box.querySelector('svg').style.width=zoom+'%'}
 box.showModal()
}
