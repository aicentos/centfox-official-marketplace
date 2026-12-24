const fs=require('fs'),path=require('path'),cp=require('child_process')
const root=path.join(__dirname,'pump-shape','cfd'),runs=path.join(__dirname,'simulations')
const py=process.env.PUMP_PYTHON||'python3'
let busy=false
module.exports=async(req,res,host)=>{
try{
 if(req.method==='GET'){
 const m=req.url.match(/^\/sim\/(v[0-9]+|demo|axial|refined|example)\/((?:case[0-3]|fine)\/)?([a-zA-Z0-9.\-]+)$/)
 const allowed=['grid.json','sections.html','torque.png','design.json','estimate.json','geometry.json','mesh.json','preview.html','impeller.step','volute.step','hydraulic.step','fluid.step','fluid.msh','fields.png','residuals.png','log.simpleFoam','log.checkMesh','result.json','run.log','ranking.json','ranking.csv','calibration.json','errors.csv']
 if(req.url==='/sim/history'){
 if(req.headers['x-design']!=='14')return res.writeHead(403).end()
 return cp.execFile(py,[path.join(root,'history.py')],(e,data)=>{res.setHeader('Content-Type','application/json');res.writeHead(e?500:200).end(e?'[]':data)})}
 let file=null
 if(m&&allowed.includes(m[3]))file=path.join(runs,m[1],m[1].startsWith('v')&&m[3]!=='run.log'?'case':'',m[2]||'',m[3])
 if(['/sim/','/sim/design.json','/sim/axial.json','/sim/factory-template.csv'].includes(req.url))file=path.join(root,req.url.slice(5)||'index.html')
 if(!file||!fs.existsSync(file))return res.writeHead(404).end()
 res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.png')?'image/png':file.endsWith('.json')?'application/json':'application/octet-stream')
 return fs.createReadStream(file).pipe(res)
 }
 if(req.method!=='POST'||!['/sim/mesh','/sim/solve','/sim/optimize','/sim/calibrate'].includes(req.url)||req.headers.origin!=='http://'+host||req.headers['x-design']!=='14')return res.writeHead(403).end()
 if(busy)return res.writeHead(409).end('正在计算')
 busy=true
 try{
 let body=''
 req.setEncoding('utf8')
 for await(let b of req){body+=b;if(body.length>131072)throw Error('输入过长')}
 let id='v'+Date.now(),dir=path.join(runs,id),dest=path.join(dir,'case')
 fs.mkdirSync(runs,{recursive:true});fs.mkdirSync(dir)
 const input=path.join(dir,'input.json')
 fs.writeFileSync(input,JSON.stringify(JSON.parse(body)))
 let args=[path.join(root,'simulate.py'),dest,'--design',input]
 if(req.url.endsWith('solve'))args.push('--solve')
 if(req.url.endsWith('optimize'))args=[path.join(root,'optimize.py'),dest,'--design',input,'--jobs','2']
 if(req.url.endsWith('calibrate'))args=[path.join(root,'bridge.py'),input,dest]
 let log=fs.openSync(path.join(dir,'run.log'),'w')
 let child=cp.spawn(py,args,{stdio:['ignore',log,log],timeout:5400000})
 fs.closeSync(log)
 const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve)})
 res.end(JSON.stringify({id,code,tail:fs.readFileSync(path.join(dir,'run.log'),'utf8').slice(-420)}))
 }finally{busy=false}
}catch(e){res.writeHead(400).end(String(e).slice(-250))}
}
