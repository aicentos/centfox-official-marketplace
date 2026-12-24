const fs=require('fs'),path=require('path'),z=require('zlib')
const spec=`泵头与接口
Rear plate|泵后盖|-78
Tie bolt|泵盖拉紧螺栓|-310|42
Tie nut|拉紧螺母|70|104
Spacer|定距隔套|-242|50
Delivery|矩形出水接管|-140|0|92
Pump cover|前泵盖|-300
Inlet|进水接头|-350
Inlet liner|进水衬套|-392
Washer|泵盖垫圈|-320
Cover bolt|泵盖螺栓头|-344
Web|进水加强筋|-334|36
Seal|泵盖垫片|-269
Pump casing|泵壳|-133
Outlet liner|出水衬套|-133|0|55
Fill boss|注水座|-133|0|25
Fill plug|注水螺塞|-133|0|56
叶轮与密封
Nut|叶轮螺母|-248
Pump hub|叶轮轮毂|-221
Vane|叶轮叶片|-206|18
Impeller|叶轮背盘|-185
Seal seat|密封座|-114
Seal face|密封环|-107
Seal spring|弹簧圈|-101
轴系与支承
Shaft|电机轴|0|0|-135
Adapter|连接座|-76
Bearing outer|轴承外圈|-48
Bearing inner|轴承内圈|-33
Bearing shield|轴承中间环|-39
End bell|前端盖|-57
Rear bell|后端盖|217
电机
Stator|电机机壳|110
Cooling fin|散热筋|110|29
Stator core|定子铁芯|2
Coil|线圈示意|2|19
Rotor|转子|-18|0|125
Rotor end|转子端环|-18|0|125
冷却与防护
Fan rim|风罩座|238
Fan cowl|风罩|330
Fan recess|格栅底圈|345
Grille ring|格栅环|366
Fan hub|格栅中心盖|389
Grille spoke|格栅辐条|378
Cooling hub|风扇轮毂|260
Fan blade|风扇叶片|279|22
电气组件
Terminal pedestal|接线盒支座|110|0|66
Terminal box|接线盒|110|0|78
Lid seal|盒盖密封垫|110|0|125
Lid|接线盒盖|110|0|142
Lid screw|盒盖螺钉头|110|0|161
Gland nut|电缆接头螺母|127|0|78
Cable gland|电缆接头|159|0|78
Gland collar|电缆锁圈|179|0|78
Capacitor|电容|110|0|110
Connector|接线排|110|0|109
Contact|接线柱|110|0|116
安装底座
Raised foot|增高座|110|60|-158
Mounting foot|安装底脚|110|43|-121
Motor support|电机支架|110|18|-82`
function make(data,file,title='H37  卧式家用泵',audit=null){
let group,map=new Map(),counts={}
for(let row of spec.split('\n')){let [key,name,x,y=0,h=0]=row.split('|');if(!name)group=key;else map.set(key,{group,name,x:+x,rad:+y,h:+h})}
let csv=['ID,组件,名称,类别,示意位移X,示意位移Y,示意位移Z']
data.forEach((o,i)=>{
let d=map.get(o.key),c=[0,1,2].map(k=>{let min=Infinity,max=-Infinity;for(let m=k;m<o.v.length;m+=3){min=Math.min(min,o.v[m]);max=Math.max(max,o.v[m])}return (min+max)/2})
let a=Math.atan2(c[2]-(audit?.params?.axis??68),c[1]),j=counts[o.key]=(counts[o.key]||0)+1
if(d){
let x=d.x
if(o.key.startsWith('Bearing'))x=c[0]<150?({'Bearing outer':-44,'Bearing inner':-8,'Bearing shield':-26}[o.key]):({'Bearing outer':128,'Bearing inner':164,'Bearing shield':146}[o.key])
if(o.key==='Seal spring')x+=j*2
if(o.key==='Grille ring')x+=j*2
o.offset=[x,d.rad*Math.cos(a),d.h+d.rad*Math.sin(a)]
o.group=d.group;o.name=d.name+(j>1?' '+j:'')
o.type=['Vane','Web','Cooling fin','Fan blade','Grille ring','Grille spoke','Fill boss'].includes(o.key)?'分解特征':'示意件'
}
if(audit?.params?.linked){
if(o.key==='Impeller')o.name='整体叶轮'
if(o.key==='Pump casing')o.name='蜗壳壁'
if(['Impeller','Pump casing'].includes(o.key))o.type='水力实体'
}
if(!o.name||!o.group||!o.offset?.every(Number.isFinite)||o.offset.length!==3)throw Error('需提供名称、组件和三轴位移')
o.id=String(i+1).padStart(3,'0')
csv.push([o.id,o.group,o.name,o.type,...o.offset.map(v=>v.toFixed(2))].join(','))})
const packed=z.gzipSync(JSON.stringify({data,title,audit}),{level:6}).toString('base64')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8')
let html=read('assembly.tpl').replace('THREE_ENGINE',()=> '/*'+read('THREE-LICENSE')+'*/\n'+read('three.min.js')).replace('PACKED_ASSEMBLY',()=>packed)
fs.writeFileSync(file+'.html',html);fs.writeFileSync(file+'.csv','\ufeff'+csv.join('\r\n'))
}
module.exports=make
if(require.main===module)make(JSON.parse(fs.readFileSync(process.argv[2])),process.argv[3],process.argv[4])
