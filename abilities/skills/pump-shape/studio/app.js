const $=id=>document.getElementById(id),id=location.hash.slice(1)||'demo',root='/studio/'+id+'/'
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const names={D_mm:'叶轮外径 mm',width_mm:'出口宽度 mm',blades:'叶片数量',sweep_deg:'包角 °',twist_deg:'扭转角 °',thickness_mm:'叶片厚度 mm',flow_m3h:'流量 m³/h',rpm:'转速 rpm',shaft_W:'轴功率预算 W',target_m:'目标扬程 m',iterations:'迭代次数'}
const tabs=['参数设计','装配检查','工程仿真','优化设计','工程出图','成本清单','版本记录','设计助手','项目文件']
let draft={}
let r,model,sel=-1,tab=0,allrows=[],pending,ready=false,locked=false
const fmt=x=>x.map(n=>+n.toFixed(3)).join(' × '),rev=x=>x==='demo'?'DEMO':x.slice(1,9).toUpperCase()
const link=(url,text)=>'<a class="link" target="_blank" href="'+url+'">'+esc(text)+'</a>'
const btn=(label,code,prime=false)=>'<button class="'+(prime?'primary':'')+'" onclick="'+code+'">'+label+'</button>'
const note=s=>{$('notice').textContent=s;$('notice').title=s}
function error(e){note(e.message);alert(e.message)}
async function api(url,body){
 const a=await fetch(url,body?{method:'POST',headers:{'X-Design':'19'},body:JSON.stringify(body)}:{})
 const v=await a.json();if(!a.ok)throw Error(v.error);return v
}
function go(x){location.hash=x;location.reload()}
function updatePart(i){
 if(ready&&i===sel)return
 sel=i
 let o=model.data[i],m=model.audit.meta[i]
 $('part').innerHTML=o?'<b>P'+o.id+'　'+esc(o.group)+'</b><h3>'+esc(o.name)+'</h3>'+fmt(m.size)+' mm<p>包络 XYZ · 体积 '+m.volume.toFixed(2)+' mm³</p>':'<b>整机属性</b><h3>'+esc(r.name)+'</h3>'+fmt(r.report.dimensions_mm)+' mm'
 featurePanel()
 if(ready&&[4,5].includes(tab))panel()
}
function switchTab(i){tab=i;panel()}
function tasks(op){
 return r.jobs.filter(j=>j.op===op).map(j=>{
 let dir=root+j.id+'/'
 return '<div class="card">'+(j.part?'P'+j.part+' · ':'')+new Date(j.created).toLocaleTimeString()+' · '+esc(j.status)+(j.iteration?' · '+j.iteration+' 次':'')+(j.error?'<p class="warn">'+esc(j.error)+'</p>':'')+
 (j.ranking?link(dir+'ranking.csv','方案比较 CSV'):'')+
 (j.result?flow(j.result,dir):j.status!=='完成'?'':op==='structure'?link(dir+'review.html','结构报告与剖面')+link(dir+'holes.csv','孔位表'):op==='part'?link(dir+'P'+j.part+'-dim.dwg','单件尺寸 DWG')+link(dir+'P'+j.part+'-dim.dxf','单件尺寸 DXF'):'')+'</div>'
 }).join('')
}
function flow(v,dir){
 return '<h3>'+v.head_m.toFixed(3)+' m　/　'+v.target_m+' m</h3>水力效率 '+(v.hydraulic_efficiency*100).toFixed(2)+'%<p>'+(!v.accepted_numerically?'未收敛或未通过检查，仅诊断':v.exceeds_budget?'功率超限':v.head_m<v.target_m?'扬程不足':'仅单网格初筛')+' · 未实测校准</p>'+link(dir+'sections.html','查看流场切片')
}
function panel(){
 const k=sel<0?'':'p'+model.data[sel].id,c=r.cost[k]||{},demo=id==='demo'
 const job=(op,title)=>demo?'<p>示例只读。新建项目后可运行。</p>':btn(title,"send('"+op+"')",true)
 const sum=Object.values(r.cost).reduce((n,x)=>n+Math.round(+x.price*100),0)/100
 let h='<h3>'+tabs[tab]+'</h3>'
 ;[...$('tabs').children].forEach((b,i)=>b.classList.toggle('on',tab===i))
 if(tab===0)h+=Object.entries(names).map(([key,label])=>'<label>'+label+'<input type="number" step="any" id="d_'+key+'" value="'+esc(draft[key]??r.design[key])+'"></label>').join('')+btn(demo?'创建项目并生成整机':'重建为新版本','build()',true)+'<p>同参数新建可直接复制。改型需 Python 和 Gmsh。视窗显示已生成版本。修改输入后需重建，仿真和报价不会沿用。</p>'
 if(tab===1)h+='<div class="card">'+r.report.objects+' 个对象 · '+r.report.watertight+' 个水密<br>'+esc(r.report.sculta)+'</div>'+btn('切换检查着色',"$('heat').click()")+r.report.gaps.map(x=>btn('P'+(x.i+1)+' / P'+(x.j+1)+'　'+x.d.toFixed(4)+' mm','locate('+x.i+','+x.j+')')).join('')+btn('返回全部',"$('reset').click()")+link(root+'H37-pairs.csv','下载检查清单')+'<p>间隙需人工复核，静态检查不判定生产合格。</p>'
 if(tab===2)h+='<p>当前版本 · '+r.design.flow_m3h+' m³/h · '+r.design.rpm+' rpm</p>'+job('flow','运行三维 CFD')+(demo?flow(r.flow,'/sim/axial/'):tasks('flow')||'<p>此版本暂无水力结果</p>')+'<h3>结构与轴系</h3><p>演示材料，前盖 0.25 MPa，轴端 100 N，网格 3 mm。</p>'+(demo?link('/v12/v160/review18/review.html','随包结构示例 · 2.4 mm'):job('structure','运行结构试算')+tasks('structure'))
 if(tab===3)h+='<p>固定流量和转速，允许改动外径、宽度及包角。先计算基准，按需追加方案并对优先方案加密。计算可能持续数十分钟。</p>'+job('optimize','启动自动优化')+tasks('optimize')+link('/sim/','独立仿真与试验校准工具')
 if(tab===4)h+=btn('预览整机尺寸图','drawing().catch(error)',true)+['H37.step','H37-dim.dwg','H37-dim.dxf','H37-sizes.csv','H37-bom.csv','design.json','report.json'].map((f,i)=>link(root+f,['整机 STEP','外形尺寸 DWG','外形尺寸 DXF','对象尺寸表','结构明细表','设计参数','装配报告'][i])).join('')+'<h3>单件投影</h3>'+(k?job('part','生成 '+k+' 工程图'):'请在左侧选择零件')+tasks('part')+'<p>线段外形尺寸仅供复核。图纸未包含完整加工公差。</p>'
 if(tab===5)h+='<div class="card">已报价 '+Object.keys(r.cost).length+' / '+model.data.length+'<h3>已填小计 ¥'+sum.toFixed(2)+'</h3>未报价不计零，按对象分摊。</div>'+(demo?'请先创建自己的项目':!k?'请先选择一个零件':'<input id="mat" placeholder="材料或牌号" value="'+esc(c.material||'')+'"><input id="amt" placeholder="该对象金额 元" value="'+esc(c.price||'')+'"><input id="src" placeholder="报价依据" value="'+esc(c.source||'')+'">'+btn('保存报价',"send('price')",true))+btn('导出报价 CSV','csv()')
 if(tab===6)h+=allrows.map(x=>'<div class="card">'+esc(x.name)+' · '+rev(x.id)+'<p>'+esc(x.stage||x.status)+' · '+(x.created?new Date(x.created).toLocaleString():'随包')+'<br>Ø'+x.design.D_mm+' mm'+(x.parent?' · 来源 '+rev(x.parent):'')+'</p>'+(x.error?'<small>'+esc(x.error)+'</small>':'')+(x.status==='完成'&&x.id!==id?btn('打开此版本',"go('"+x.id+"')"):'')+'</div>').join('')
 if(tab===7)h+='<p>复制任务给已打开 Pump 目录的 Codex。助手可借助本地命令新建版本。返回后点同步项目。网页不向云端发送图纸。</p><textarea id="prompt" style="width:100%;height:160px">先读 pump-shape/SKILL.md，使用 studio/project.cjs 查看版本 '+id+'，保持转速和流量，将叶轮外径改为 105 mm，生成新版本并核对干涉。</textarea>'+btn('复制给设计助手',"navigator.clipboard.writeText($('prompt').value).then(()=>note('已复制'))",true)+link('/work','独立 DWG 与建模工具')+btn('检测运行环境','env()')+'<p id="env"></p>'
 if(tab===7)h+=btn('提交本地设计任务','submitTask()',true)+'<div id="inbox"></div>'
 if(tab===8)h+=imports()
 if(tab===5)h+='<div id="compare"></div>'
 $('panel').innerHTML=h
 if(tab===5){compareCosts();catalog(c)}
 if((tab===7||tab===8)&&id!=='demo')loadFiles().catch(error)
 if(tab===0)for(const k of Object.keys(names))$('d_'+k).oninput=e=>{draft[k]=e.target.value;note('参数草稿 · 视窗与计算仍对应已生成版本')}
}
async function env(){
 const box=$('env');box.textContent='正在检测本机…'
 try{const x=await api('/studio/env')
 box.textContent=Object.entries(x).map(([k,v])=>k+(v?' ✓':' 未检测到')).join('　')
 }catch(e){box.textContent=e.message}
}
function csv(){
 const rows=[['编号','名称','材料','金额_CNY','依据','类别','规格'],...model.data.map(o=>{let x=r.cost['p'+o.id]||{};return ['p'+o.id,o.name,x.material,x.price,x.source,x.category,x.spec]})]
 const a=document.createElement('a');a.download=rev(id)+'-cost.csv';a.href=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(v=>v.map(z=>'"'+String(z??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')]))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function build(fork=false){
 const name=fork||id==='demo'?prompt('新项目名称','H37 改型'):undefined
 if((fork||id==='demo')&&!name?.trim())return
 if(Object.values(draft).some(x=>x===''))return alert('参数不能为空')
 const params=Object.fromEntries(Object.entries(draft).map(([k,v])=>[k,Number(v)]))
 send('build',{name,params})
}
async function send(op,opts={}){
 if(locked)return
 if(op!=='build'&&Object.keys(draft).some(k=>Number(draft[k])!==r.design[k])&&!confirm('当前有未应用的参数。继续使用已生成版本执行此操作？'))return
 locked=true
 try{
 if(op==='price')opts={part:'p'+model.data[sel].id,price:$('amt').value,spec:$('spec').value,category:$('category').value,material:$('mat').value,source:$('src').value}
 if(op==='part')opts.part=sel+1
 if(op==='price'&&!opts.price&&!confirm('清除当前对象已保存的报价？'))return
 const a=await api('/studio/run',{op,id,...opts})
 if(op==='price'){r=a;panel();note('报价已保存');return}
 pending=a.id;note('任务已提交，保持服务窗口开启');await poll()
 }catch(e){error(e)}finally{locked=false}
}
async function poll(){
 allrows=await api('/studio/list')
 const sel=$('versions');sel.replaceChildren()
 for(const x of allrows)if(x.status==='完成')sel.add(new Option(x.name+' · '+rev(x.id),x.id))
 sel.value=id
 if(!pending){if(tab===6)panel();return}
 if(pending.startsWith('r')){
 const x=allrows.find(a=>a.id===pending)
 note(x.stage||x.error||x.status);if(tab===6)panel()
 if(x.status==='完成'){pending=null;go(x.id);return}
 if(['未通过','已中断'].includes(x.status)){pending=null;switchTab(6);return}
 }else{
 r=await api(root+'state')
 const j=r.jobs.find(x=>x.id===pending)
 if([2,3,4].includes(tab))panel()
 if(j?.status!=='运行中'){pending=null;note(j?.status||'任务终止');return}
 }
 setTimeout(()=>poll().catch(error),2500)
}
async function init(){
 r=await api(root+'state');await poll()
 $('versions').onchange=e=>go(e.target.value);$('create').onclick=()=>build(true);$('refresh').onclick=async()=>{r=await api(root+'state');await poll();switchTab(6);note('已同步 · 选择版本查看')}
 $('title').textContent=r.name;$('rev').textContent='H37   /   '+rev(id);$('extent').textContent=fmt(r.report.dimensions_mm)+' mm'
 model=await api(root+'model');$('count').textContent=model.data.length+' 件'
 $('health').textContent='间隙待核 '+r.report.gaps.length+'　·　'+r.design.rpm+' rpm　·　目标 '+r.design.target_m+' m'
 tabs.forEach((s,i)=>{let b=document.createElement('button');b.textContent=s;b.onclick=()=>switchTab(i);$('tabs').append(b)})
 viewport(model.data,model.audit);ready=true;panel();startPlus();if(!location.hash)library()
 pending=r.jobs.find(x=>x.status==='运行中')?.id
 if(pending)poll()
}
init().catch(error)
