<!doctype html><meta charset="utf-8"><title>水力部件 · V16</title>
<style>body{margin:0;background:radial-gradient(#f9fcff,#cfdee6);font:15px system-ui;color:#15314b}aside,header{position:absolute;left:4%;z-index:2}header{top:5%}h1{font-size:23px;margin:6px 0}aside{bottom:5%;background:#ffffffdf;padding:14px;border-radius:10px}label{margin-right:12px}input{vertical-align:middle;accent-color:#00776b}small{color:#006961;letter-spacing:2px}</style>
<header><small>泵研 V16　/　HYDRAULIC DESIGN</small><h1 id="title"></h1>拖动旋转　·　滚轮缩放　·　单位 mm</header>
<aside><label><input checked id="a" type="checkbox">叶轮</label><label><input checked id="b" type="checkbox">蜗壳</label><label><input id="c" type="checkbox">流体域</label>拆分 <input id="slide" type="range" value="0"></aside>
<script>THREE_SRC</script>
<script>
const d=PROFILE_DATA,T=THREE,$=id=>document.getElementById(id),scene=new T.Scene(),camera=new T.OrthographicCamera(-100,100,100,-100,.1,1500),ren=new T.WebGLRenderer({alpha:true,antialias:true})
$('title').textContent='Ø'+d.R*2+'　/　'+d.blades.length+' 叶片　/　流道宽 '+d.w
document.body.append(ren.domElement);ren.setPixelRatio(Math.min(devicePixelRatio,2))
const rotor=new T.Group();scene.add(rotor)
function path(pts){return new T.Shape(pts.map(p=>new T.Vector2(...p)))}
function body(s,z,h,color,parent=scene,opacity=1){
let geo=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:90})
if(d.inlet&&h===d.w&&z===0){
 const pos=geo.attributes.position
 for(let i=0;i<pos.count;i++){
 const x=pos.getX(i),y=pos.getY(i),r=Math.hypot(x,y)
 const t=d.twist*Math.PI/180*Math.min(1,Math.max(0,(r-11)/6))*Math.min(1,Math.max(0,(d.R-r)/(d.R-17)))*pos.getZ(i)/d.w
 pos.setXY(i,x*Math.cos(t)-y*Math.sin(t),x*Math.sin(t)+y*Math.cos(t))
 }
 geo.computeVertexNormals()
}
let m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.42,metalness:.24,transparent:opacity<1,opacity,side:T.DoubleSide}))
m.position.z=z;parent.add(m);return m}
let plate=new T.Shape();plate.absarc(0,0,d.R,0,Math.PI*2,false)
let hole=new T.Path();hole.absarc(0,0,d.bore,0,Math.PI*2,true);plate.holes.push(hole)
body(plate,-4,4,0xc67825,rotor);d.blades.forEach(p=>body(path(p),0,d.w,0xffb644,rotor))
const wall=body(path(d.casing),-4,d.w+4,0x11669e),channel=path(d.outer)
channel.holes=(d.inlet?d.blades:[d.eye,...d.blades]).map(path)
const fluid=body(channel,0,d.w,0x0cadb3,scene,.52)
if(d.inlet){
 body(path(d.eye),d.w+d.clearance,d.inlet,0x0cadb3,fluid,.52)
 body(path(d.outer),d.w,d.clearance,0x0cadb3,fluid,.5)
 $('title').textContent+='　·　展向扭转 '+d.twist+'°'
}
scene.add(new T.HemisphereLight(0xffffff,0x68869a,1.55))
const sun=new T.DirectionalLight(0xffffff,2.15);sun.position.set(-45,-70,100);scene.add(sun)
let x=.47,y=.65,zoom=1
function draw(){let H=(d.R+63)/zoom,W=H*innerWidth/innerHeight
Object.assign(camera,{left:-W,right:W,top:H,bottom:-H});camera.up.set(0,0,1)
camera.position.set(450*Math.sin(x)*Math.sin(y),-450*Math.cos(x)*Math.sin(y),450*Math.cos(y));camera.lookAt(0,0,0);camera.updateProjectionMatrix()
rotor.visible=$('a').checked;wall.visible=$('b').checked;fluid.visible=$('c').checked
rotor.position.z=-$('slide').value*.47;wall.position.z=$('slide').value*.47;ren.render(scene,camera)}
onresize=()=>{ren.setSize(innerWidth,innerHeight);draw()};onresize()
ren.domElement.onpointermove=e=>{if(e.buttons){x-=e.movementX*.01;y=Math.max(.01,Math.min(3.13,y+e.movementY*.01));draw()}}
onwheel=e=>{zoom=Math.max(.45,Math.min(5,zoom*Math.exp(-.001*e.deltaY)));draw()}
oninput=draw
</script>
