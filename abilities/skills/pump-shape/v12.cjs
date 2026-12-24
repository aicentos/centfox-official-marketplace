const fs=require('fs'),path=require('path'),exec=require('util').promisify(require('child_process').execFile)
let busy=false
module.exports=async(req,res,host)=>{
 const hit=req.url.match(/^\/v12\/(base|v\d+)\/(review18\/(?:review\.html|holes\.csv|engineering\.json)|H37(?:-dim|-sizes|-pairs|-bom)?\.(?:step|html|dwg|dxf|csv|png)|P\d+(?:-dim)?\.(?:dwg|dxf)|audit\.json|lint\.json|interfaces\.json|report\.json|design\.json|geometry\.json)$/)
 if(req.method==='GET'&&hit){
 const file=path.join(__dirname,'versions',hit[1],hit[2])
 if(!fs.existsSync(file))return res.writeHead(404).end()
 res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream')
 return fs.createReadStream(file).pipe(res)}
 if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['x-design']!=='12'||busy)return res.writeHead(403).end('请求被拒或已有任务')
 busy=true
 try{
 let body=''
 for await(let c of req){body+=c;if(body.length>512)throw Error()}
 let run=(script,...args)=>exec(process.execPath,[path.join(__dirname,'pump-shape',script+'.cjs'),...args],{timeout:1800000,maxBuffer:8e6})
 let id='v'+Date.now(),dir=path.join(__dirname,'versions',id)
 if(req.url==='/v12/link'){
 const match=body.match(/^(demo|v[0-9]+)(?:\/((?:case[0-3]|fine)))?$/)
 if(!match||match[1]==='demo'&&!match[2])throw Error('非法来源')
 const src=path.join(__dirname,'simulations',match[1],match[1]==='demo'?'':'case',match[2]||'')
 await run('integrate',src,dir)
 res.end('/v12/'+id+'/H37.html')
 }else if(req.url==='/v12/build'){
 await run('H37',dir,JSON.stringify(JSON.parse(body)))
 await run('cad',path.join(dir,'H37.step'),dir)
 res.end('/v12/'+id+'/H37.html')
 }else{
 let m=req.url.match(/^\/v12\/(base|v\d+)\/part$/)
 if(!m||!/^\d+$/.test(body)||+body<1||+body>999)throw Error()
 dir=path.join(__dirname,'versions',m[1])
 if(+body>JSON.parse(fs.readFileSync(path.join(dir,'audit.json'))).meta.length)throw Error('超出对象数')
 await run('cad',path.join(dir,'H37.step'),dir,body)
 res.end('/v12/'+m[1]+'/P'+body)
 }
 }catch(e){console.error(String(e).slice(-350));res.writeHead(400).end('生成失败，请查看启动窗口及参数范围')}finally{busy=false}
}
