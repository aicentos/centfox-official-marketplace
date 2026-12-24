<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>V16 · 流场切片</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#12334a;background:#eef3f6;font:15px/1.65 system-ui}header{background:#102e42;padding:18px 5%;color:white;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}b{color:#76e1c5;letter-spacing:.08em}main{max-width:1300px;margin:20px auto;display:grid;grid-template-columns: minmax(0,1fr) 315px;gap:16px;padding:0 16px}article,aside{background:white;border-radius:14px;padding:18px}canvas{width:100%;display:block}button,select{background:#eff4f6;color:inherit;border:0;padding:10px 14px;font:inherit;border-radius:8px;cursor:pointer;margin:3px}button.on{background:#02695f;color:white}input,select{width:100%;accent-color:#087568}small{color:#4f6879}#legend{height:11px;border-radius:8px}#range{display:flex;justify-content:space-between}h2{margin:8px 0}#read{min-height:110px;padding:12px;background:#edf7f5;border-radius:10px;white-space:pre-line}#flag{color:#a35518}hr{border:none;border-top:1px solid #d9e5e8;margin:20px 0}@media(max-width:800px){main{grid-template-columns:1fr}}
</style><header><b>PUMP 16　 /　3D MRF</b><span id="info"></span></header>
<main><article><div id="modes"><button class="on">静压</button><button>绝对速度</button><button>轴向速度</button></div>
<canvas width="1250" height="1040"></canvas><div id="legend"></div><div id="range"></div></article>
<aside><small>轴向切片　 /　Z</small><h2 id="z"></h2><input id="slide" aria-label="轴向分层" type="range" min="0"><select id="layer" aria-label="切片位置"></select>
<p><small>前几层为叶轮流道，其后为叶顶间隙和轴向入口。入口单独放大显示。颜色标尺在所有层间固定。</small></p>
<hr><h2>单元读数</h2><div id="read">移动指针或轻触切片查看单元值</div>
<hr><p id="flag"></p><small>静压以出口为零。显示棱柱中截面与单元中心值，不做跨壁插值。计算结果尚未经过台架验证。</small></aside></main>
<script>
const {layers,passed,design:d}=FIELD_DATA,$=id=>document.getElementById(id),cv=document.querySelector('canvas'),ctx=cv.getContext('2d'),colors=[[28,37,96],[45,88,146],[12,149,161],[98,197,132],[248,218,79],[230,83,39]],units=['kPa','m/s','m/s']
let mode=0,index=Math.floor((d.layers-1)/2),paths=[]
$('info').textContent='Ø'+d.D_mm+' mm　·　'+d.flow_m3h+' m³/h　·　'+d.rpm+' rpm　·　展向扭转 '+d.twist_deg+'°'
$('flag').textContent=passed?'通过数值初筛，未校准':'未通过数值检查，仅供诊断'
$('legend').style.background='linear-gradient(90deg,'+colors.map(c=>'rgb('+c+')').join(',')+')'
const labels=layers.map((l,i)=>(i<d.layers?'流道 '+(i+1):i===d.layers?'叶顶间隙':'轴向入口 '+(i-d.layers))+' · '+l.z.toFixed(2)+' mm')
labels.forEach((s,i)=>$('layer').add(new Option(s,i)))
$('slide').max=layers.length-1
function draw(){
 const values=layers.flatMap(l=>l.tri.map(t=>t[6+mode]))
 let lo=Infinity,hi=-Infinity;for(let v of values){lo=Math.min(lo,v);hi=Math.max(hi,v)}
 $('range').innerHTML=[0,.25,.5,.75,1].map(k=>'<span>'+(lo+k*(hi-lo)).toFixed(2)+' '+units[mode]+'</span>').join('')
 $('slide').value=$('layer').value=index;$('z').textContent=labels[index]
 ctx.clearRect(0,0,cv.width,cv.height);paths=[]
 const zoom=index>d.layers?41:480/(d.D_mm/2+33)
 for(let t of layers[index].tri){
 let p=new Path2D()
 for(let j=0;j<6;j+=2)p[j?'lineTo':'moveTo'](595+t[j]*zoom,540-t[j+1]*zoom)
 p.closePath();paths.push([p,t])
 let s=Math.min(4.99999,5*(t[6+mode]-lo)/(hi-lo||1)),i=Math.floor(s)
 ctx.strokeStyle=ctx.fillStyle='rgb('+colors[i].map((a,j)=>Math.round(a+(colors[i+1][j]-a)*(s-i)))+')'
 ctx.fill(p);ctx.stroke(p)
 }
 $('read').textContent='移动指针或轻触切片查看单元值'
}
function probe(e){
 let b=cv.getBoundingClientRect(),x=(e.clientX-b.left)*cv.width/b.width,y=(e.clientY-b.top)*cv.height/b.height
 let hit=paths.find(([p])=>ctx.isPointInPath(p,x,y))
 $('read').textContent=hit?['静压','绝对速度','轴向速度'].map((s,i)=>s+'　'+hit[1][6+i].toFixed(3)+' '+units[i]).join('\n'):'当前位置无流体单元'
}
cv.onpointermove=cv.onpointerdown=probe
$('slide').oninput=$('layer').onchange=e=>{index=+e.target.value;draw()}
document.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{document.querySelector('.on').className='';b.className='on';mode=i;draw()})
draw()
</script></html>
