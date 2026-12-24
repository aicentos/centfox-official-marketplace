function draw(){
if(!mesh)return
let c=$('cv').getContext('2d'),{vertices:v,triangles:f}=mesh,ps=[],co=Math.cos,si=Math.sin
for(let i=0;i<v.length;i+=3){
let x=v[i],y=v[i+1],z=v[i+2],u=x*co(ay)+z*si(ay),w=z*co(ay)-x*si(ay)
ps.push([u,y*co(ax)-w*si(ax),y*si(ax)+w*co(ax)])}
let range=[0,1].map(k=>{let a=ps.map(p=>p[k]);return [Math.min(...a),Math.max(...a)]}),s=Math.min(...range.map(([a,b],k)=>(k?480:1030)/(b-a)))
for(let p of ps)for(let k of [0,1])p[k]=(k?290:600)+(p[k]-(range[k][0]+range[k][1])/2)*s*(k?-1:1)
let faces=[]
for(let i=0;i<f.length;i+=3)faces.push([ps[f[i]],ps[f[i+1]],ps[f[i+2]]])
let depth=t=>t[0][2]+t[1][2]+t[2][2]
c.clearRect(0,0,1200,580)
for(let [p,q,t] of faces.sort((a,b)=>depth(a)-depth(b))){
let [x,y,z]=q.map((n,i)=>n-p[i]),[u,v,w]=t.map((n,i)=>n-p[i]),a=y*w-z*v,b=z*u-x*w,d=x*v-y*u,h=Math.abs(.3*a-.65*b+.7*d)/Math.hypot(a,b,d)
c.fillStyle=c.strokeStyle='hsl(183 46% '+(32+54*h)+'%)';c.beginPath();c.moveTo(...p);c.lineTo(...q);c.lineTo(...t);c.closePath();c.fill();c.stroke()}
}
$('cv').onpointerdown=e=>e.target.setPointerCapture(e.pointerId)
$('cv').onpointermove=e=>{if(e.buttons){ay+=e.movementX*.012;ax+=e.movementY*.012;draw()}}
