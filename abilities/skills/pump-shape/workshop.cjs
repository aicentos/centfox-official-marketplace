const fs=require('fs'),path=require('path'),cp=require('child_process'),base=path.join(__dirname,'history')
const valid=id=>/^v[0-9]{13}-[0-9a-f]{8}$/.test(id)
let busy=false
module.exports=async(req,res,host)=>{
const send=(v,status=200,mime='application/json')=>{res.setHeader('Content-Type',mime);res.setHeader('Cache-Control','no-store');res.writeHead(status).end(mime==='application/json'?JSON.stringify(v):v)}
const url=req.url
if(req.method==='GET'&&['/work','/canvas.js'].includes(url))return send(fs.readFileSync(path.join(__dirname,url==='/work'?'work.html':'canvas.js')),200,url==='/work'?'text/html; charset=utf-8':'text/javascript')
if(req.headers['x-design']!=='10'||req.headers.origin&&req.headers.origin!=='http://'+host)return res.writeHead(403).end()
fs.mkdirSync(base,{recursive:true})
if(url==='/parts')return send(require('./pump-shape/parts.json'))
if(url==='/history')return send(fs.readdirSync(base).filter(valid).sort().reverse())
let [,cmd,id,file]=url.split('/')
if(cmd==='file'&&valid(id)&&['part.dwg','part.step','params.json','report.json','mesh.json'].includes(file)){
 const p=path.join(base,id,file)
 if(!fs.existsSync(p))return send({error:'无对应文件'},404)
 return send(fs.readFileSync(p),200,'application/octet-stream')}
if(url!=='/job'||req.method!=='POST'||req.headers.origin!=='http://'+host)return res.writeHead(403).end()
if(busy)return send({error:'本机有任务执行中'},409)
busy=true
let tmp
try{
 let chunks=[],len=0;for await(let b of req){if((len+=b.length)>14000000)throw Error('文件超过限制');chunks.push(b)}
 let data=JSON.parse(Buffer.concat(chunks)),{drawing,job}=data
 if(!job||!Object.hasOwn(require('./pump-shape/parts.json'),job.kind))throw Error('未知类型')
 tmp=fs.mkdtempSync(path.join(base,'.pending-'))
 let f=path.join(tmp,'job.json'),o=path.join(tmp,'result'),args=[path.join(__dirname,'pump-shape/job.mjs'),f,o]
 fs.writeFileSync(f,JSON.stringify(job))
 if(drawing){let d=path.join(tmp,'input.dwg');fs.writeFileSync(d,Buffer.from(drawing,'base64'));args.push(d)}
 let stdout=await new Promise((resolve,reject)=>cp.execFile(process.execPath,args,{timeout:100000,maxBuffer:2e6},(err,text,stderr)=>err?reject(Error(stderr.match(/(?:Error|TypeError): ([^\n]+)/)?.[1]||'几何内核失败或超时，请核对输入')):resolve(text)))
 if(drawing&&!job.confirm)return send({params:JSON.parse(stdout.trim().split('\n').at(-1))})
 let version='v'+Date.now()+'-'+require('crypto').randomBytes(4).toString('hex')
 let report=JSON.parse(fs.readFileSync(path.join(o,'report.json')))
 report.parent=valid(job.parent)?job.parent:null;report.version=version
 if(drawing)report.dwgSha256=require('crypto').createHash('sha256').update(Buffer.from(drawing,'base64')).digest('hex')
 fs.writeFileSync(path.join(o,'report.json'),JSON.stringify(report,null,2))
 fs.renameSync(o,path.join(base,version));send({version})
}catch(e){send({error:e.message.slice(0,320)},400)}finally{busy=false;if(tmp)fs.rmSync(tmp,{recursive:true,force:true})}
}
