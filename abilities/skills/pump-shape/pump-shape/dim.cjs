// Unassociated line annotations, dimensions in mm. Keep the original views untouched.
const fs=require('fs'),path=require('path'),write=require('./write.cjs')
module.exports=function dimensions(dest,xyz){
 const base=fs.readFileSync(dest+'.dxf','utf8').split('0\r\nENDSEC\r\n0\r\nEOF')[0]
 const views=JSON.parse(fs.readFileSync(dest+'-cad.json')).views
 const lines=[]
 let n=views.at(-1).n
 function line(x,y,u,v){
   lines.push(0,'LINE',5,(++n+255).toString(16),100,'AcDbEntity',8,'LIMIT',100,'AcDbLine',10,x,20,y,30,0,11,u,21,v,31,0)
 }
 const digits=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abcdfg']
 const bars=[[0,4,2,4],[2,4,2,2],[2,2,2,0],[0,0,2,0],[0,0,0,2],[0,2,0,4],[0,2,2,2]]
 function dim(x,y,len,value,vertical){
   if(!Number.isFinite(value)||value<=0||Math.abs(value-len)>.1)throw Error('投影与实体尺寸不符')
   const label=String(+value.toFixed(3))
   const k=Math.min(1.5,len/(label.length*3+6))
   function add(a,b,c,d){if(vertical)line(x+b,y+a,x+d,y+c);else line(x+a,y-b,x+c,y-d)}
   add(0,k,0,12*k);add(len,k,len,12*k);add(0,10*k,len,10*k)
   for(let s of [-1,1]){
     add(0,10*k,2*k,(10+s*.6)*k);add(len,10*k,len-2*k,(10+s*.6)*k)
   }
   let pos=(len-(label.length*3-1)*k)/2
   for(let digit of label){
     if(digit==='.')add(pos+k,8*k,pos+1.3*k,8*k)
     else for(let bar of digits[digit]){
       let [a,b,c,d]=bars[bar.charCodeAt(0)-97]
       add(pos+a*k,(8-b)*k,pos+c*k,(8-d)*k)
     }
     pos+=3*k
   }
 }
 const a=views[0].width
 const vals=base.split(/\r?\n/);let z=0
 for(let i=vals.indexOf('ENTITIES')+1;i<vals.length-1;i+=2){
   if(vals[i]==='8'&&vals[i+1]==='YZ')break
   if(['20','21'].includes(vals[i]))z=Math.max(z,+vals[i+1])
 }
 dim(0,0,a,xyz[0],false);dim(a+30,0,views[1].width,xyz[1],false);dim(a,0,z,xyz[2],true)
 const doc=base+lines.concat(0,'ENDSEC',0,'EOF','').join('\r\n')
 const out=dest+'-dim'
 fs.writeFileSync(out+'.dxf',doc);fs.writeFileSync(out+'.dwg',write(doc))
 require('child_process').execFileSync(process.execPath,[path.join(__dirname,'inspect.mjs'),out+'.dwg',out+'.json'])
 const info=JSON.parse(fs.readFileSync(out+'.json'))
 if(info.units!==4||info.counts.LINE!==n)throw Error('尺寸图回读失败')
 fs.writeFileSync(out+'.json',JSON.stringify({extent_mm:xyz,review_only:true,readback:info},null,2))
}
