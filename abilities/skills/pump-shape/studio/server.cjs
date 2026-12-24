const fs=require('fs'),path=require('path'),p=require('./project.cjs')
module.exports=async(req,res,host)=>{
 const json=o=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(o))}
 function file(f){
 if(!fs.existsSync(f))throw Error('文件不存在')
 const type={'.css':'text/css','.js':'text/javascript','.html':'text/html','.json':'application/json','.csv':'text/csv'}
 res.setHeader('Content-Type',type[path.extname(f)]||'application/octet-stream')
 fs.createReadStream(f).on('error',()=>res.destroy()).pipe(res)
 }
 try{
 res.setHeader('Cache-Control','no-store')
 const url=req.url
 const files=require('./files.cjs')
 const post=url.match(/^\/studio\/(r[0-9a-f-]{36})\/(step|dwg|section|task|done)$/)
 if(post&&req.method==='POST'&&req.headers.origin==='http://'+host&&req.headers['x-design']==='19')return json(await files.submit(req,post[1],post[2]))
 if(req.method==='POST'&&url==='/studio/run'&&req.headers.origin==='http://'+host&&req.headers['x-design']==='19'){
 let s='';req.setEncoding('utf8');for await(const b of req){s+=b;if(s.length>6000)throw Error('输入太长')}
 return json(await p.action(JSON.parse(s)))
 }
 if(req.method!=='GET')throw Error('请求不支持')
 if(url==='/')return file(path.join(__dirname,'index.html'))
 if(url==='/studio/env'){
 const run=require('util').promisify(require('child_process').execFile)
 const result=await run(process.execPath,[path.join(__dirname,'env.cjs')],{timeout:80000})
 return json(JSON.parse(result.stdout))
 }
 if(url==='/studio/prices'){
 const values=[]
 for(const x of p.list())if(x.status==='完成'&&x.id!=='demo'){
 const dest=path.join(p.folder(x.id),'cost.json')
 if(fs.existsSync(dest))for(const price of Object.values(JSON.parse(fs.readFileSync(dest))))if(price.category)values.push({...price,id:x.id})
 }
 return json(values)
 }
 if(url==='/studio/dashboard')return json(p.list().map(x=>{
 const demo=x.id==='demo',ok=x.status==='完成'
 const state=ok?p.state(x.id):{},jobs=state.jobs||[]
 const phase=op=>{const j=jobs.find(a=>a.op===op);return j?.result?.accepted_numerically&&j.result.head_m<j.result.target_m?'扬程不足':j?.status||'未运行'}
 const todo=demo||!ok?0:files.list(x.id).filter(a=>a.kind==='task'&&!a.done).length
 return {...x,category:demo?'示例':Object.entries(p.state('demo').design).some(([k,v])=>v!==x.design[k])?'参数改型':'家用离心泵',todo,thumb:ok&&fs.existsSync(path.join(p.machine(x.id),'H37.png')),flow:demo?'扬程不足':phase('flow'),structure:demo?'演示':phase('structure'),priced:Object.keys(state.cost||{}).length}
 }))
 if(url==='/studio/list')return json(p.list())
 if(url==='/studio/three.js')return file(path.join(p.root,'pump-shape/three.min.js'))
 if(/^\/studio\/(app.js|ux.js|plus.js|view.js|style.css)$/.test(url))return file(path.join(p.root,url))
 const m=url.match(/^\/studio\/(demo|r[0-9a-f-]{36})\/(.+)$/)
 if(!m)throw Error('无效路径')
 const [,id,k]=m
 if(k==='files')return json(files.list(id))
 const doc=k.match(/^files\/([0-9a-f-]{36})\/(input\.(step|dwg)|info\.json|plan\.json|preview\.html|solid\/section\.(step|dwg|json))$/)
 if(doc&&doc[2]==='plan.json')return file(await files.prepare(id,doc[1]))
 if(doc)return file(path.join(files.home(id),doc[1],doc[2]))
 if(k==='thumb')return file(path.join(p.machine(id),'H37.png'))
 if(k==='state')return json(p.state(id))
 const base=p.machine(id)
 const exact=k.match(/^exact-([0-9]{1,3})-([0-9]{1,3})$/)
 if(exact){
 const run=require('util').promisify(require('child_process').execFile)
 const result=await run(process.execPath,[path.join(p.root,'pump-shape/exact.cjs'),path.join(base,'H37.step'),JSON.stringify({a:+exact[1],b:+exact[2]})],{timeout:90000,maxBuffer:4000000})
 return json(JSON.parse(result.stdout))
 }
 if(k==='model'){
 const h=fs.readFileSync(path.join(base,'H37.html'),'utf8')
 const a=h.indexOf("atob('H4s")+6;if(a===5)throw Error('缺少网格')
 res.setHeader('Content-Type','application/json');res.setHeader('Content-Encoding','gzip')
 return res.end(Buffer.from(h.slice(a,h.indexOf("'",a)),'base64'))
 }
 if(/^(H37(-dim|-sizes|-bom|-pairs)?\.(dwg|dxf|csv|step|html)|report.json|design.json|audit.json)$/.test(k))return file(path.join(base,k))
 const job=k.match(/^(j[0-9a-f-]{36})\/(sections\.html|review\.html|ranking\.csv|result\.json|engineering\.json|holes\.csv|P\d+-dim\.(dwg|dxf))$/)
 if(job)return file(path.join(p.folder(id),job[1],'out',job[2]))
 throw Error('未找到文件')
 }catch(e){res.statusCode=400;json({error:e.message})}
}
