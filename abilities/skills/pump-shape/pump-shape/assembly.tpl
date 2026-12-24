<!DOCTYPE html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>泵研 · 装配浏览</title>
<style>
*{box-sizing:border-box}body{font:14px/1.5 system-ui,sans-serif;color:#172f44;margin:0;background:#f2f6f9}header,nav,.row,footer,.toolbar{display:flex;align-items:center;gap:10px}header{height:72px;padding:0 24px;background:#112d41;color:white}header strong{font-size:20px}header span{color:#9bbacc}header b{color:#51e1cc;letter-spacing:2px}header i{height:22px;border-left:1px solid #436073;margin:0 10px}button,input,select{font:inherit;color:inherit;background:white;border:1px solid #ccd9e1;border-radius:8px;padding:8px 12px;cursor:pointer}button:hover,button.on{background:#dbf4f2;border-color:#65bdb7;color:#005e61}button:disabled{opacity:.5;cursor:auto}main{display:grid;grid-template-columns:minmax(0,1fr) 294px;height:calc(100dvh - 72px)}article{display:flex;flex-direction:column;min-height:0;min-width:0}#stage{position:relative;flex:1;min-height:0;background:radial-gradient(#ffffff,#dce8f0);overflow:hidden}canvas{touch-action:none;cursor:grab;display:block}aside{display:flex;flex-direction:column;gap:10px;padding:18px;background:white;min-height:0;border-left:1px solid #d7e1e8}#list{overflow:auto;flex:1}#list button{display:flex;width:100%;gap:9px;align-items:center;text-align:left;border-color:transparent;padding:7px}#list button.on{background:#c9efed}#list small{font:12px monospace;color:#648092}#list i{width:12px;height:12px;border-radius:4px}#list em{font-size:11px;margin-left:auto;color:#627889;font-style:normal}nav{flex-wrap:wrap;position:absolute;top:15px;left:18px;right:18px}#detail{position:absolute;left:20px;bottom:18px;background:#ffffffee;border-radius:10px;padding:12px;display:none;box-shadow:0 4px 30px #25476515}#detail b{display:block;margin-bottom:7px}footer{padding:16px 20px;background:white;flex-wrap:wrap}#slider{flex:1;min-width:100px;padding:0;accent-color:#008888}#play{background:#007b79;color:#fff;border:0;min-width:90px}#pct{font:14px monospace;width:42px}#hint{position:absolute;bottom:12px;right:18px;font-size:12px;color:#55748c;pointer-events:none}.row{justify-content:space-between}.sub{font-size:12px;color:#567185}.spacer{flex:1}#reset{background:transparent;color:white}#load{position:absolute;top:48%;left:20%;right:20%;text-align:center}#search{min-width:0}
@media(max-width:800px){header{padding:0 12px;height:55px}header strong{font-size:15px}header span,header b,header i,#hint{display:none}main{height:auto;display:block}article{height:69dvh}aside{height:58dvh}nav{top:8px;left:8px;gap:4px}button{padding:7px 8px}footer{gap:6px;padding:8px}#detail{bottom:4px;left:4px;padding:6px}#detail b{margin:0}}
</style>
<header><b>PUMP / 11</b><i></i><strong id="title">装配浏览</strong><span>外形与内部结构示意</span><div class="spacer"></div><button id="reset">全部复位</button></header>
<main><article><div id="stage"><div id="load">加载本地三维实体…</div>
<nav><button id="assembled" class="on">整机</button><button id="explode">爆炸图</button><button id="grid">全部平铺</button><button id="cut">剖切</button><div class="spacer"></div><button id="angle">轴测</button><button id="front">侧视</button><button id="end">端视</button></nav>
<div id="hint">拖动旋转 · 滚轮缩放 · 双击单看</div>
<div id="detail"><b id="label"></b><button id="solo">单独看</button> <button id="hide">隐藏</button> <button id="back">返回全部</button></div></div>
<footer><button id="play">自动拆开</button><span>合拢</span><input id="slider" aria-label="拆分程度" type="range" min="0" max="100" value="0"><span>拆开</span><b id="pct">0%</b></footer></article>
<aside><section hidden id="panel" style="overflow:auto;max-height:49%;font-size:12px;flex-shrink:0"><strong id="summary12"></strong>
<div id="stats" style="white-space:pre-line"></div>
<button id="heat">着色 · 🔴重叠 🟠间隙 🟢未命中</button>
<select style="width:100%" id="issues"><option value="">问题定位 · 返回整机</option></select>
<div id="measure"></div><div id="files"></div>
<details id="edit12"><summary style="cursor:pointer;color:teal">参数改型 / 单件 CAD</summary>
<div id="classicInputs">叶轮外径 mm <input type="number" min="85" max="95" id="dia" style="width:75px"><br>
叶片角 ° <input type="number" id="theta" min="18" max="26" style="width:75px"><br>
间隙阈值 mm <input type="number" id="gap12" style="width:75px" step=".01"><br>
<label><input type="checkbox" id="trim" style="width:auto">缩短散热筋和辐条试验</label><br>
<button id="rebuild">重建并复核</button></div><button id="partcad">选中件转 CAD</button></details><div id="msg12"></div></section><div class="row"><strong>结构清单</strong><span id="count"></span></div><select id="groups" aria-label="组件"><option value="">全部组件</option></select><input id="search" placeholder="搜索名称或编号"><div class="row"><button id="show">显示全部</button><small id="visible"></small></div><div id="list"></div><div class="sub">分解特征包括一体成形的筋和叶片。位移仅供展示，不代表维修顺序或实际装配间隙。</div></aside></main>
<script>THREE_ENGINE</script>
<script>
const $=id=>document.getElementById(id),T=THREE
async function run(){
const raw=Uint8Array.from(atob('PACKED_ASSEMBLY'),x=>x.charCodeAt(0))
const {data,title,audit}=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
$('title').textContent=title;$('count').textContent=data.length+' 个对象'
const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,30000),renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true}),cv=renderer.domElement,stage=$('stage')
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.localClippingEnabled=true;stage.append(cv)
const vec=(...a)=>new T.Vector3(...a),plane=new T.Plane(vec(0,1,0),0)
cam.up.set(0,0,1)
let hemi=new T.HemisphereLight(0xffffff,0x829bab,1.9);hemi.position.set(0,0,1);scene.add(hemi)
for(let [x,y,z,i] of [[-3,-4,6,2.3],[2,3,4,2.5],[-5,1,0,.75]]){let l=new T.DirectionalLight(0xffffff,i);l.position.set(x,y,z);scene.add(l)}
let meshes=[],selected=-1,only=-1,hidden=new Set(),az=-.83,el=.39,zoom=1,p=0,spread=0,clip=false,seq=0,moving=false
let cols=Math.ceil(Math.sqrt(data.length*1.7)),groups=new Set()
data.forEach((o,i)=>{
let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(o.v,3));g.setAttribute('normal',new T.Float32BufferAttribute(o.n,3));g.setIndex(o.t);g.computeBoundingBox()
let m=new T.Mesh(g,new T.MeshStandardMaterial({color:o.color,metalness:.29,roughness:.48,side:T.DoubleSide}))
m.userData.index=i;scene.add(m);meshes.push(m)
o.center=g.boundingBox.getCenter(vec());o.diag=g.boundingBox.getSize(vec()).length();o.delta=vec(...o.offset)
o.cell=vec((i%cols)*110,0,-Math.floor(i/cols)*110)
groups.add(o.group)
let bt=document.createElement('button');o.button=bt
bt.innerHTML='<small></small><i></i><span></span><em></em>';bt.children[0].textContent=o.id;bt.children[1].style.background=o.color;bt.children[2].textContent=o.name;bt.children[3].textContent=o.type||''
bt.onclick=()=>{hidden.delete(i);if(only>=0)only=i;pick(i)};$('list').append(bt)
})
let focusPair=null,issues=[],heat=false
const dims=x=>x.map(n=>+n.toFixed(3)).join(' × ')
function clearPair(){focusPair=null;if(audit){$('issues').value='';$('measure').textContent=''}}
function tint(i){
 if(!heat)return 0
 if(focusPair)return issues.find(x=>x.i===focusPair[0]&&x.j===focusPair[1]).v>1e-6?0xc31813:0xc25600
 let related=issues.filter(x=>i===x.i||i===x.j)
 return related.some(x=>x.v>1e-6)?0xc31813:related.length?0xc25600:audit.errors.length?0:0x007c46
}
if(audit){
 const a=audit,k=a.params,live=location.protocol==='http:'&&location.hostname==='127.0.0.1'
 const root=live?(location.pathname==='/assembly'?'/v12/base/':'./'):(location.pathname.endsWith('/Pump/H37.html')?'versions/base/':'./')
 issues=a.pairs.filter(x=>['重叠','间隙'].includes(x.status))
 const n=issues.filter(x=>x.status==='重叠').length
 $('panel').hidden=false
 $('summary12').textContent=dims(a.dimensions)+' mm · '+data.length+' 项'
 $('stats').textContent='叶轮 Ø'+k.impeller+' · 轴 Ø15 mm · 体积合计 '+(a.total/1000).toFixed(1)+' cm³（未扣重叠）\n'+a.sculta+' · 水密 '+a.meta.filter(m=>m.watertight).length+'/'+data.length+' · 长厚比≥100 共 '+a.meta.filter(m=>m.aspect>=100).length+' 项\nSTEP 精算 '+a.tested+' 对 · 失败 '+a.errors.length+' · 重叠 '+(a.ref?a.ref.overlaps+' → ':'')+n+' · 间隙≤'+k.gap+' mm 共 '+(issues.length-n)+' 对'
 const clearance=a.pairs.find(q=>data[q.i].key==='Pump casing'&&data[q.j].key==='Impeller')
 if(clearance)$('stats').textContent+=(k.linked?'\n叶轮至蜗壳 ':'\n背盘至泵壳 ')+clearance.d.toFixed(3)+' mm · 去退化后异常边涉及 '+a.meta.filter(m=>m.boundary).length+' 项'
 issues.forEach((x,i)=>$('issues').add(new Option(x.status+' '+[x.i,x.j].map(j=>data[j].id+data[j].name).join(' / '),i)))
 $('issues').onchange=()=>{
 let x=issues[$('issues').value];stop();all();clip=false;p=spread=0
 if(x){focusPair=[x.i,x.j];heat=true;$('issues').value=issues.indexOf(x);$('measure').textContent='公共体积 '+x.v.toFixed(6)+' mm³ · 距离 '+x.d.toFixed(5)+' mm'}
 draw()}
 $('heat').onclick=()=>{heat=!heat;draw()}
 function link(file,text){let b=document.createElement('a');b.href=file.startsWith('/')?file:root+file;b.textContent=text+'　';b.target='_blank';$('files').append(b)}
 for(let ext of ['step','dwg','dxf'])link('H37.'+ext,ext.toUpperCase())
 link('H37-sizes.csv','尺寸表');link('H37-pairs.csv','复核表')
 if(k.linked){
 document.querySelector('header b').textContent='PUMP / 17'
 $('classicInputs').hidden=true
 $('edit12').querySelector('summary').textContent='单件 CAD'
 $('stats').textContent+='\n轴高 '+k.axis+' · 盖 Ø'+k.coverOD+' · 孔距圆 Ø'+k.boltPCD+' mm\n'+k.blades+' 叶片 · 宽 '+k.width+' mm · 包角 '+k.sweep+'°'
 link('H37-dim.dwg','外形尺寸 DWG');link('H37-dim.dxf','外形尺寸 DXF');link('H37-bom.csv','结构清单');link('interfaces.json','接口检查');link('report.json','整机报告');link('design.json','设计参数')
 if(live)link('/sim/','水力改型')
 }else if(live){link('/v12/base/H37.html','原版');link('/v12/v95/H37.html','95 mm 试验')}
 if(a.sculta.startsWith('sculta ')){link('H37.png','四视图');link('lint.json','Sculta')}
 $('dia').value=k.impeller;$('theta').value=k.angle??22;$('gap12').value=k.gap;$('trim').checked=!!k.trim
 async function post(path,body){
 $('msg12').textContent='计算中，请保持页面开启…'
 let r=await fetch(path,{method:'POST',headers:{'x-design':'12'},body}),s=await r.text()
 $('msg12').textContent=r.ok?'已完成':s
 if(r.ok)return s}
 if(live){
 $('rebuild').onclick=async()=>{let url=await post('/v12/build',JSON.stringify({impeller:+$('dia').value,angle:+$('theta').value,gap:+$('gap12').value,trim:$('trim').checked}));if(url)location.assign(url)}
 $('partcad').onclick=async()=>{if(selected<0)return $('msg12').textContent='请先选择单件'
 let s=await post(root+'part',String(selected+1));if(s)for(let ext of ['.dwg','.dxf','-dim.dwg','-dim.dxf'])link(s.split('/').pop()+ext,s.split('/').pop()+ext)}
 }else{$('edit12').hidden=true;$('msg12').textContent='改型与单件投影请从技能包 Start 启动'}
}

for(let g of groups)$('groups').add(new Option(g,g))
function draw(){
let w=stage.clientWidth,h=stage.clientHeight,bb=new T.Box3(),n=0
let filter=$('groups').value,key=$('search').value.trim().toLowerCase()
meshes.forEach((m,i)=>{
let o=data[i],inGroup=!filter||filter===o.group
o.button.style.display=inGroup&&(o.id+o.name+o.group).toLowerCase().includes(key)?'flex':'none'
o.button.style.opacity=hidden.has(i)?.4:1;o.button.classList.toggle('on',i===selected)
m.visible=focusPair?focusPair.includes(i):only>=0?only===i:inGroup&&!hidden.has(i)
if(!m.visible)return
n++
m.material.emissive.setHex(i===selected&&only<0?0x954412:tint(i))
m.material.clippingPlanes=clip?[plane]:[]
let a=only>=0?0:spread
m.scale.setScalar(1+a*(86/o.diag-1))
m.position.copy(o.center).addScaledVector(o.delta,p).lerp(o.cell,a).addScaledVector(o.center,-m.scale.x)
let box=m.geometry.boundingBox.clone();box.min.multiplyScalar(m.scale.x);box.max.multiplyScalar(m.scale.x);bb.union(box.translate(m.position))
})
$('visible').textContent=n+' 个可见'
let ctr=bb.getCenter(vec()),dir=vec(Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el))
cam.position.copy(ctr).addScaledVector(dir,10000);cam.lookAt(ctr);cam.updateMatrixWorld()
let projected=new T.Box3()
for(let m of meshes)if(m.visible){m.updateMatrix();projected.union(m.geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(cam.matrixWorldInverse,m.matrix)))}
let bounds=projected.getSize(vec()),shift=projected.getCenter(vec());if(n){cam.translateX(shift.x);cam.translateY(shift.y);cam.updateMatrixWorld()}
let s=Math.max(bounds.x/w,bounds.y/h,0.001)*1.21/zoom
Object.assign(cam,{left:-w*s/2,right:w*s/2,top:h*s*.54,bottom:-h*s*.46})
cam.updateProjectionMatrix();renderer.render(scene,cam)
$('slider').value=Math.round(p*100);$('pct').textContent=$('slider').value+'%'
$('play').textContent=moving?'暂停':p>.995||spread?'自动合拢':'自动拆开'
for(let [id,v] of [['assembled',!p&&!spread],['explode',p===1&&!spread],['grid',spread===1],['cut',clip]])$(id).classList.toggle('on',!!v)
$('detail').style.display=selected>=0?'block':'none'
if(selected>=0){let o=data[selected];$('label').textContent=o.id+'  '+o.name+'  ·  '+o.group;if(audit){let m=audit.meta[selected];$('label').textContent+=' ｜ XYZ '+dims(m.size)+' mm · '+m.volume.toFixed(2)+' mm³ · 长厚比 '+m.aspect.toFixed(1)+' · 退化面 '+m.collapsed+' · 异常边 '+m.boundary};$('solo').textContent=only>=0?'取消单看':'单独看'}
}
function stop(){seq++;moving=false}
function pick(i){clearPair();selected=i;draw()}
function all(){clearPair();only=selected=-1;hidden.clear();$('groups').value='';$('search').value='';zoom=1}
function transition(end,grid=0){
clearPair();stop();only=selected=-1;zoom=1;clip=false
const a=p,b=spread,ax=az,ex=el,t0=performance.now(),id=seq,tx=grid?-.45:(end?-.6:-.83),te=grid?.18:(end?.29:.39)
moving=true
function tick(t){if(id!==seq)return
let u=Math.min(1,Math.max(0,(t-t0)/1650)),v=u*u*(3-2*u)
p=a+(end-a)*v;spread=b+(grid-b)*v;az=ax+(tx-ax)*v;el=ex+(te-ex)*v
if(u===1){moving=false;p=end;spread=grid}
draw();if(moving)requestAnimationFrame(tick)}
requestAnimationFrame(tick)}
$('assembled').onclick=()=>transition(0);$('explode').onclick=()=>transition(1);$('grid').onclick=()=>transition(0,1)
$('play').onclick=()=>{if(moving){stop();draw()}else transition(p>.995||spread?0:1)}
$('slider').oninput=()=>{stop();only=-1;spread=0;p=Number($('slider').value)/100;draw()}
$('reset').onclick=()=>{stop();all();p=spread=0;clip=false;az=-.83;el=.39;draw()}
$('cut').onclick=()=>{stop();clip=!clip;if(clip){only=-1;spread=p=0;az=-.24;el=.18}draw()}
$('groups').onchange=()=>{clearPair();stop();selected=only=-1;zoom=1;hidden.clear();$('search').value='';draw()}
$('search').oninput=draw
$('show').onclick=$('back').onclick=()=>{stop();all();clip=false;draw()}
$('solo').onclick=()=>{stop();only=only===selected?-1:selected;clip=false;zoom=1;draw()}
$('hide').onclick=()=>{hidden.add(selected);only=selected=-1;draw()}
for(let [id,x,y] of [['angle',-.83,.39],['front',0,0],['end',-Math.PI/2,0]])$(id).onclick=()=>{stop();az=x;el=y;zoom=1;draw()}
$('play').title='拆装演示，点击暂停'
let down,ray=new T.Raycaster()
cv.onpointerdown=e=>{stop();down=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)}
cv.onpointermove=e=>{if(e.buttons){az-=e.movementX*.009;el=Math.max(-1.54,Math.min(1.54,el+e.movementY*.009));draw()}}
cv.onpointerup=e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return
let b=cv.getBoundingClientRect();ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},cam)
let hit=ray.intersectObjects(meshes.filter(m=>m.visible),false).find(h=>!clip||h.point.y>=0)
if(hit){let i=hit.object.userData.index;$('search').value='';pick(i);data[i].button.scrollIntoView({block:'nearest'})}else{only=-1;pick(-1)}}
cv.ondblclick=()=>{if(selected>=0)$('solo').click()}
cv.onwheel=e=>{e.preventDefault();zoom=Math.max(.3,Math.min(8,zoom*Math.exp(-e.deltaY*.001)));draw()}
$('load').remove();new ResizeObserver(()=>{renderer.setSize(stage.clientWidth,stage.clientHeight);draw()}).observe(stage)
if(location.hash==='#explode')p=1
draw()
}
run().catch(e=>{$('load').textContent='加载失败，请使用支持 WebGL 的新版浏览器。'+e.message})
</script></html>
