async function plan(key){
 const {entities,loops,skipped}=await api(root+'files/'+key+'/plan.json')
 const file=(await api(root+'files')).find(x=>x.k===key)
 if(!entities.length)throw Error('未识别可预览图元')
 const box=$('library')
 box.innerHTML='<div class="row"><h2>DWG　'+esc(file.name)+'</h2><button id="fit">适应</button><button id="close">关闭</button></div><small>滚轮缩放 · 拖动平移 · 单击选择　'+entities.length+' 个图元 · 未显示 '+skipped+' 项　'+esc(file.warning||'')+'</small><div class="cols"><canvas id="paper" width="1200" height="940"></canvas><div><div id="pick">点击轮廓、圆或尺寸文字</div><div id="edit"></div></div></div>'
 if(!box.open)box.showModal()
 $('close').onclick=()=>box.close()
 const cv=$('paper'),ctx=cv.getContext('2d'),holes=[]
 let zoom,ox,oy,focus=null,index=0,down
 const can=!!file.loops&&!file.warning
 const xmin=[],ymin=[]
 for(const e of entities){
 xmin.push(e.x-(e.r||0),e.u??e.x+(e.r||0));ymin.push(e.y-(e.r||0),e.v??e.y+(e.r||0))
 }
 function fit(){
 const min=a=>a.reduce((x,y)=>Math.min(x,y)),max=a=>a.reduce((x,y)=>Math.max(x,y))
 zoom=Math.min(1080/Math.max(.1,max(xmin)-min(xmin)),820/Math.max(.1,max(ymin)-min(ymin)))
 ox=600-zoom*(min(xmin)+max(xmin))/2;oy=470+zoom*(min(ymin)+max(ymin))/2;draw()
 }
 const X=x=>ox+x*zoom,Y=y=>oy-y*zoom
 const sets=new Map();loops.forEach((l,i)=>l.forEach(h=>sets.set(h,i+1)))
 function draw(){
 ctx.clearRect(0,0,1200,940);ctx.font='18px sans-serif'
 for(const e of entities){
 const path=e.path=new Path2D(),x=X(e.x),y=Y(e.y)
 if(e.k==='LINE'){path.moveTo(x,y);path.lineTo(X(e.u),Y(e.v))}
 else if(e.r)path.arc(x,y,e.r*zoom,e.k==='ARC'?-e.s:0,e.k==='ARC'?-e.t:Math.PI*2,e.k==='ARC')
 else path.rect(x,y-19,ctx.measureText(e.text).width,22)
 const active=focus===e||index&&sets.get(e.id)===index
 ctx.strokeStyle=ctx.fillStyle=active?'#da5c18':e.k==='CIRCLE'?'#008472':e.text?'#6352a1':'#224768'
 ctx.lineWidth=active?4:1.6
 if(e.text!==undefined)ctx.fillText(e.text,x,y);else ctx.stroke(path)
 }
 for(const h of holes){ctx.beginPath();ctx.arc(X(h.x),Y(h.y),h.d*zoom/2,0,Math.PI*2);ctx.strokeStyle='#c62f43';ctx.lineWidth=4;ctx.stroke()}
 }
 function pos(e){const b=cv.getBoundingClientRect();return [(e.clientX-b.left)*1200/b.width,(e.clientY-b.top)*940/b.height]}
 cv.onwheel=e=>{e.preventDefault();const [x,y]=pos(e),m=e.deltaY<0?1.2:1/1.2;ox=x+(ox-x)*m;oy=y+(oy-y)*m;zoom*=m;draw()}
 cv.onpointerdown=e=>{down=pos(e);cv.setPointerCapture(e.pointerId)}
 cv.onpointermove=e=>{if(down&&e.buttons){ox+=e.movementX*1200/cv.clientWidth;oy+=e.movementY*940/cv.clientHeight;draw()}}
 cv.onpointerup=e=>{
 const [x,y]=pos(e);if(!down||Math.hypot(x-down[0],y-down[1])>8)return
 down=null;ctx.lineWidth=15
 const v=entities.find(t=>t.text&&ctx.isPointInPath(t.path,x,y))||entities.find(t=>ctx.isPointInStroke(t.path,x,y))
 if(!v)return
 focus=v;if(sets.has(v.id))index=sets.get(v.id)
 $('pick').textContent=v.k+' · '+v.id+' · '+v.l+'　'+(v.text!==undefined?v.text:v.r?'Ø '+ +(v.r*2).toFixed(5):'长度 '+ +Math.hypot(v.u-v.x,v.v-v.y).toFixed(5))
 if(can){
 if(index)$('loop').value=index
 if(v.k==='CIRCLE'){ $('hx').value=v.x;$('hy').value=v.y;$('hd').value=v.r*2 }
 }
 draw()
 }
 $('fit').onclick=fit;fit()
 if(!can){$('edit').textContent='无可靠毫米闭合轮廓，仅供核对。';return}
 $('edit').innerHTML='<label>轮廓<select id="loop"><option value="0">请选择</option></select></label><label>深度 mm<input type="number" id="depth"></label><h3>新增通孔</h3><p>点圆读取坐标，可改孔径。未添加的圆不扣孔。</p>'+['X','Y','D'].map(l=>'<label>'+l+'<input type="number" id="h'+l.toLowerCase()+'"></label>').join('')+'<button id="addhole">加入孔</button> <button id="undo">撤销孔</button><small id="n"></small><button id="generate" class="primary">生成新 STEP 与 DWG</button>'
 loops.forEach((l,i)=>$('loop').add(new Option(i+1+' · '+l.length+' 边',i+1)))
 $('loop').onchange=()=>{index=+$('loop').value;focus=null;draw()}
 function refresh(){$('n').textContent=' '+holes.length+' 孔';draw()}
 $('undo').onclick=()=>{holes.pop();refresh()}
 $('addhole').onclick=()=>{let [x,y,d]=['hx','hy','hd'].map(k=>$(k).valueAsNumber);if(!Number.isFinite(x+y+d)||d<=0)return alert('请填写孔坐标和正直径');holes.push({x,y,d});refresh()}
 $('generate').onclick=async function(){
 if(!index||!($('depth').valueAsNumber>0))return alert('请选择轮廓并输入深度')
 this.disabled=true
 try{await saveFile('section',JSON.stringify({source:key,index,depth:+$('depth').value,holes}));box.close()}catch(e){error(e)}finally{this.disabled=false}
 }
}
async function exact(){
 const a=sel+1,b=+$('other').value,div=$('features')
 div.textContent='正在读取 STEP…'
 const {features,distance}=await api(root+'exact-'+a+'-'+b)
 if(!div.isConnected)return
 div.innerHTML=(distance!=null?'<p>两实体最短距离 '+ +distance.toFixed(6)+' mm，零值需核对重叠</p>':'')+'<select id="fa"></select><select id="fb"></select><div class="card" id="metric"></div><small>按 STEP 面序号。仅平行面或同轴圆柱可用于核对名义壁厚，须确认两面之间为连续材料。</small>'
 const fmt=v=>+v.toFixed(5)
 function show(){
 const x=features[$('fa').value],y=features[$('fb').value];if(!x||!y)return
 const dot=(u,v)=>u.reduce((s,t,i)=>s+t*v[i],0)
 const cos=Math.min(1,Math.abs(dot(x.axis,y.axis))),d=x.pos.map((v,i)=>v-y.pos[i])
 const axial=dot(x.axis,d),gap=Math.hypot(...d.map((v,i)=>v-axial*x.axis[i]))
 let text='法向或轴线小夹角 '+fmt(Math.acos(cos)*180/Math.PI)+'°'
 if(x.type===y.type&&cos>1-1e-10)text+=x.diameter?' · 圆心距（轴距） '+fmt(gap)+' mm'+(gap<1e-6?' · 径向差 '+fmt(Math.abs(x.diameter-y.diameter)/2)+' mm':''):' · 平面间距 '+fmt(Math.abs(axial))+' mm'
 if(x.i===y.i)text='请选两个不同面'
 $('metric').textContent=text
 }
 for(const k of ['fa','fb']){
 const s=$(k);features.forEach((f,i)=>s.add(new Option('F'+(f.i+1)+' '+(f.diameter?(f.inside?'内':'外')+'圆柱 Ø'+fmt(f.diameter):'平面')+' · '+f.pos.map(fmt).join(','),i)));s.onchange=show
 }
 if(features.length>1)$('fb').selectedIndex=1
 show()
}
function featurePanel(){
 const o=model.data[sel]
 if(!o)return
 $('part').insertAdjacentHTML('beforeend','<details><summary>STEP 精确测量</summary><select id="other"><option value="0">本件面特征</option></select><button id="calc">计算</button><div id="features"></div></details>'+ (o.key==='Impeller'?btn('编辑叶轮直径和叶片参数','editRotor()'):sel===0?btn('泵盖基圆联动改型','editCover()'):''))
 model.data.forEach((v,i)=>{if(sel!==i)$('other').add(new Option('至 P'+v.id+' '+v.name,i+1))})
 $('calc').onclick=()=>exact().catch(error)
}
function editRotor(){switchTab(0);$('d_D_mm').focus();$('d_D_mm').select();note('修改后点重建为新版本 · 泵盖与蜗壳将联动')}
async function library(){
 const box=$('library')
 box.innerHTML='<div class="row"><h2>最近项目</h2><button id="newproj">＋ 新项目</button><button id="resume">返回工作台</button></div><p>按版本创建时间排序 · 当前支持 H37 家用离心泵与参数改型</p><div class="row"><input id="query" placeholder="搜索项目或版本"><select id="filter"><option>全部</option><option>示例</option><option>家用离心泵</option><option>参数改型</option><option>待处理</option></select></div><div id="tiles"></div>'
 if(!box.open)box.showModal()
 $('resume').onclick=()=>box.close()
 $('newproj').onclick=()=>{box.close();build(true)}
 const rows=await api('/studio/dashboard')
 if(!$('filter'))return
 function display(){
 const q=$('query').value.toLowerCase(),v=$('filter').value
 $('tiles').innerHTML=rows.filter(x=>(x.name+x.id).toLowerCase().includes(q)&&(v==='全部'||v===x.category||v==='待处理'&&x.todo)).map(x=>'<button '+(x.status==='完成'?'onclick="go(\''+x.id+'\')"':'disabled')+'>'+(x.thumb?'<img loading="lazy" src="/studio/'+x.id+'/thumb">':'')+'<small>'+x.category+'　/　'+rev(x.id)+'</small><b>'+esc(x.name)+'</b><p>Ø'+x.design.D_mm+' · '+x.design.blades+' 叶片　'+(x.created?new Date(x.created).toLocaleDateString():'随包')+'</p><small>设计 · '+esc(x.status==='运行中'&&x.stage||x.status)+'　待处理 '+x.todo+'</small><p>水力 '+esc(x.flow)+'　结构 '+esc(x.structure)+'<br>报价 '+x.priced+' / '+(x.count||138)+'</p></button>').join('')||'暂无匹配版本'
 }
 $('query').oninput=$('filter').onchange=display;display()
}
function catalog(c){
 if(!$('mat'))return
 const o=model.data[sel]
 $('mat').insertAdjacentHTML('beforebegin','<select id="historyQuote"><option value="">复用本机历史工作报价</option></select><select id="category"></select><select id="preset"></select><input placeholder="规格或企业料号" id="spec"><select id="alloy"></select><small>候选仅作录入模板。轴承内外圈属于同套，避免重复计价。材料和报价不修改三维几何。</small>')
 reuseQuotes().catch(error)
 const t=$('category'),presets={'自制件':['自定义'],'轴承':['深沟球轴承','角接触球轴承'],'紧固件':['六角头螺栓','六角螺母','平垫圈'],'密封件':['机械密封','O 形圈','密封垫']}
 Object.keys(presets).forEach(s=>t.add(new Option(s,s)))
 t.value=c.category||(/轴承/.test(o.name)?'轴承':/螺|垫圈/.test(o.name)?'紧固件':/密封/.test(o.name)?'密封件':'自制件')
 function choices(){
 const b=$('preset');b.replaceChildren(new Option('选择零件类型',''))
 for(const x of presets[t.value]||[])b.add(new Option(x,x))
 b.onchange=()=>{$('spec').value=b.value}
 }
 t.onchange=()=>{choices();$('spec').value=''};choices();$('spec').value=c.spec||''
 for(const x of ['材料候选','HT250','QT450-10','304 不锈钢','45 钢','GCr15','NBR','EPDM','SiC'])$('alloy').add(new Option(x,x))
 $('alloy').onchange=()=>{if($('alloy').selectedIndex)$('mat').value=$('alloy').value}
}
function editCover(){
 const d=Number(draft.D_mm??r.design.D_mm)
 const raw=prompt('H37 泵盖基圆直径 mm（162–197）。将同步修改叶轮外径、轴高和螺栓分布圆。',String(d+82))
 if(raw===null)return
 const cover=Number(raw)
 if(!(cover>=162&&cover<=197))return alert('超出 H37 叶轮 80–115 mm 范围')
 const rotor=+(cover-82).toFixed(5)
 draft.D_mm=rotor;switchTab(0)
 $('panel').insertAdjacentHTML('afterbegin','<div class="card">草稿 · 泵盖 Ø'+cover+' → 叶轮 Ø'+rotor+'，轴高 '+(rotor/2+47)+'，螺栓分布圆 Ø'+(rotor+68)+' mm。重建后生效。</div>')
 $('d_D_mm').addEventListener('input',()=>$('panel').querySelector('.card')?.remove(),{once:true})
}
async function reuseQuotes(){
 const target=$('historyQuote')
 const prices=await api('/studio/prices')
 if(!target.isConnected)return
 prices.forEach((x,i)=>target.add(new Option(x.category+' · '+x.spec+' · '+x.material+' ¥'+x.price+' / '+rev(x.id),i)))
 target.onchange=()=>{
 const x=prices[target.value];if(!x)return
 $('category').value=x.category;$('category').onchange()
 $('spec').value=x.spec;$('mat').value=x.material;$('amt').value=x.price;$('src').value=x.source
 note('已填入历史工作报价，请核对版本、规格与时效后手动保存')
 }
}
