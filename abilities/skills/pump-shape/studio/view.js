function viewport(data,audit){const T=THREE;const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,30000),renderer=new T.WebGLRenderer({alpha:true,preserveDrawingBuffer:true,antialias:true}),cv=renderer.domElement,stage=$('stage')
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.localClippingEnabled=true;stage.append(cv)
const vec=(...a)=>new T.Vector3(...a),plane=new T.Plane(vec(0,1,0),0)
cam.up.set(0,0,1)
let hemi=new T.HemisphereLight(0xffffff,0x829bab,1.9);hemi.position.set(0,0,1);scene.add(hemi)
for(let [x,y,z,i] of [[-3,-4,6,2.3],[2,3,4,2.5],[-5,1,0,.75]]){let l=new T.DirectionalLight(0xffffff,i);l.position.set(x,y,z);scene.add(l)}
let measuring=false,first=null
const marks=new T.Group();scene.add(marks)
function clearMeasure(){first=null;for(const m of [...marks.children]){m.geometry.dispose();m.material.dispose();marks.remove(m)}$('reading').textContent=''}
$('ruler').onclick=()=>{clearMeasure();measuring=!measuring;$('ruler').classList.toggle('on',measuring);if(measuring){stop();all();p=spread=0;draw();$('reading').textContent='选两点 · 网格近似'}}
$('fade').oninput=()=>{for(const m of meshes){m.material.transparent=+$('fade').value>0;m.material.opacity=1-$('fade').value/100;m.material.needsUpdate=true}draw()}
const full=new T.Box3()
$('axis').onchange=$('offset').oninput=()=>{clearMeasure();draw()}
let meshes=[],selected=-1,only=-1,hidden=new Set(),az=-.83,el=.39,zoom=1,p=0,spread=0,clip=false,seq=0,moving=false
let cols=Math.ceil(Math.sqrt(data.length*1.7)),groups=new Set()
data.forEach((o,i)=>{
let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(o.v,3));g.setAttribute('normal',new T.Float32BufferAttribute(o.n,3));g.setIndex(o.t);g.computeBoundingBox();full.union(g.boundingBox)
let m=new T.Mesh(g,new T.MeshStandardMaterial({color:o.color,metalness:.29,roughness:.48,side:T.DoubleSide}))
m.userData.index=i;scene.add(m);meshes.push(m)
o.center=g.boundingBox.getCenter(vec());o.diag=g.boundingBox.getSize(vec()).length();o.delta=vec(...o.offset)
o.cell=vec((i%cols)*110,0,-Math.floor(i/cols)*110)
groups.add(o.group)
let bt=document.createElement('button');o.button=bt
bt.innerHTML='<small></small><i></i><span></span><em></em>';bt.children[0].textContent=o.id;bt.children[1].style.background=o.color;bt.children[2].textContent=o.name;bt.children[3].textContent=o.type||''
bt.title=o.name;bt.onclick=()=>{hidden.delete(i);if(only>=0)only=i;pick(i)};$('list').append(bt)
})
let focusPair=null,issues=audit.pairs.filter(x=>['重叠','间隙'].includes(x.status)),heat=false
const dims=x=>x.map(n=>+n.toFixed(3)).join(' × ')
function clearPair(){focusPair=null;if(audit){$('issues').value='';$('measure').textContent=''}}
function tint(i){
 if(!heat)return 0
 if(focusPair)return issues.find(x=>x.i===focusPair[0]&&x.j===focusPair[1]).v>1e-6?0xc31813:0xc25600
 let related=issues.filter(x=>i===x.i||i===x.j)
 return related.some(x=>x.v>1e-6)?0xc31813:related.length?0xc25600:audit.errors.length?0:0x007c46
}
for(let g of groups)$('groups').add(new Option(g,g))
function draw(){
$('slice').hidden=!clip
if(clip){const k=$('axis').value.toLowerCase();plane.normal.set(0,0,0);plane.normal[k]=1;plane.constant=-full.min[k]-(full.max[k]-full.min[k])*$('offset').value/100}
if(p||spread||only>=0||focusPair){clearMeasure();measuring=false;$('ruler').classList.remove('on')}
updatePart(selected);let w=stage.clientWidth,h=stage.clientHeight,bb=new T.Box3(),n=0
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
$('reset').onclick=()=>{clearMeasure();measuring=false;$('ruler').classList.remove('on');$('fade').value=0;$('fade').oninput();stop();all();p=spread=0;clip=false;az=-.83;el=.39;draw()}
$('cut').onclick=()=>{stop();clip=!clip;if(clip){only=-1;spread=p=0;az=-.24;el=.18}draw()}
$('groups').onchange=()=>{clearPair();stop();selected=only=-1;zoom=1;hidden.clear();$('search').value='';draw()}
$('search').oninput=draw
$('show').onclick=$('back').onclick=()=>{stop();all();clip=false;draw()}
$('solo').onclick=()=>{stop();only=only===selected?-1:selected;clip=false;zoom=1;draw()}
$('hide').onclick=()=>{hidden.add(selected);only=selected=-1;draw()}
for(let [id,x,y] of [['angle',-.83,.39],['front',0,0],['end',-Math.PI/2,0]])$(id).onclick=()=>{stop();az=x;el=y;zoom=1;draw()}
$('play').title='拆装演示，点击暂停'
$('heat').onclick=()=>{heat=!heat;draw()};window.locate=(i,j)=>{stop();all();clip=false;p=spread=0;focusPair=[i,j];heat=true;draw()};let down,ray=new T.Raycaster()
cv.onpointerdown=e=>{stop();down=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)}
cv.onpointermove=e=>{if(e.buttons){az-=e.movementX*.009;el=Math.max(-1.54,Math.min(1.54,el+e.movementY*.009));draw()}}
cv.onpointerup=e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return
let b=cv.getBoundingClientRect();ray.setFromCamera({x:2*(e.clientX-b.left)/b.width-1,y:1-2*(e.clientY-b.top)/b.height},cam)
let hit=ray.intersectObjects(meshes.filter(m=>m.visible),false).find(h=>!clip||plane.distanceToPoint(h.point)>=0)
if(hit&&measuring){
 const pt=hit.point
 if(!first)clearMeasure()
 const dot=new T.Mesh(new T.SphereGeometry(1.5),new T.MeshBasicMaterial({color:0xff6435,depthTest:false}));dot.position.copy(pt);dot.renderOrder=99;marks.add(dot)
 if(first){
 const line=new T.Line(new T.BufferGeometry().setFromPoints([first,pt]),new T.LineBasicMaterial({color:0xff6435,depthTest:false}));line.renderOrder=99;marks.add(line)
 $('reading').textContent='约 '+first.distanceTo(pt).toFixed(2)+' mm';first=null
 }else{first=pt;$('reading').textContent='请选择第二点'}
 draw();return
}
if(hit){let i=hit.object.userData.index;$('search').value='';pick(i);data[i].button.scrollIntoView({block:'nearest'})}else{only=-1;pick(-1)}}
cv.ondblclick=()=>{if(!measuring&&selected>=0)$('solo').click()}
cv.onwheel=e=>{e.preventDefault();zoom=Math.max(.3,Math.min(8,zoom*Math.exp(-e.deltaY*.001)));draw()}
$('load').remove();new ResizeObserver(()=>{renderer.setSize(stage.clientWidth,stage.clientHeight);draw()}).observe(stage)
draw()}
